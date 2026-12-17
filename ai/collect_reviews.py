"""Small Shopee pilot collector. No login, cookies, proxy or challenge bypass.

The website endpoint is undocumented and may no longer accept public requests.
Review text is preserved; author fields are never exported. No automatic labels.
"""
import csv
import hashlib
import json
import re
import time
import unicodedata
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlparse
from urllib.request import Request, urlopen
from urllib.robotparser import RobotFileParser

AGENT = 'DACN2-ResearchPilot/1.0'
ENDPOINT = 'https://shopee.vn/api/v2/item/get_ratings'
ASPECTS = ['fabric', 'fashion_style', 'fashion_design', 'size_fit', 'price',
           'service_combined', 'general_product', 'lipstick_colour',
           'lipstick_texture', 'smell', 'staying_power', 'shipping', 'packing']


class CollectionStopped(RuntimeError):
    pass


def fingerprint(text):
    normalized = ' '.join(unicodedata.normalize('NFKC', text).casefold().split())
    return hashlib.sha256(normalized.encode('utf-8')).hexdigest()


def product_ids(url):
    parsed = urlparse(url)
    if parsed.scheme != 'https' or parsed.hostname not in ('shopee.vn', 'www.shopee.vn'):
        raise ValueError('Use a full https://shopee.vn product link, not a shortened link.')
    match = re.search(r'(?:/product/|/shop/)(\d+)/(\d+)/?$', parsed.path)
    if not match:
        match = re.search(r'-i\.(\d+)\.(\d+)/?$', parsed.path)
    if not match:
        raise ValueError('Cannot find shop_id/item_id in this product link.')
    return match.groups()


def fetch_json(url):
    try:
        with urlopen(Request(url, headers={'User-Agent': AGENT, 'Accept': 'application/json'}), timeout=25) as response:
            if urlparse(response.url).hostname != 'shopee.vn':
                raise CollectionStopped('Redirect outside Shopee endpoint; stop.')
            content = response.read(5_000_001)
            if len(content) > 5_000_000:
                raise CollectionStopped('Unexpected response size; stop.')
        return json.loads(content)
    except HTTPError as error:
        raise CollectionStopped(f'Public endpoint returned HTTP {error.code}; no retry/bypass.') from error
    except (URLError, json.JSONDecodeError) as error:
        # Do not log response bodies, cookies or personal information.
        raise CollectionStopped(f'Cannot read public JSON ({type(error).__name__}); no retry/bypass.') from error


def check_robots():
    url = 'https://shopee.vn/robots.txt'
    try:
        with urlopen(Request(url, headers={'User-Agent': AGENT}), timeout=25) as response:
            text = response.read(500_001)
        if len(text) > 500_000:
            raise CollectionStopped('Unexpected robots.txt size.')
        robots = RobotFileParser(url)
        robots.parse(text.decode('utf-8').splitlines())
    except (HTTPError, URLError, UnicodeError) as error:
        raise CollectionStopped('Cannot verify robots.txt; stop.') from error
    if not robots.can_fetch(AGENT, ENDPOINT):
        raise CollectionStopped('robots.txt disallows this endpoint; stop.')
    return max(3, robots.crawl_delay(AGENT) or 0)


def collect(products, output, *, limit_per_industry=50, max_pages=5,
            snapshot=None, request_json=None, robots_check=None, sleep=time.sleep):
    """Create a fresh pilot folder; exclude exact public-snapshot text matches.

    Products: dicts with url, industry (fashion/beauty), product_name. Beauty is
    lipstick only, a scope declaration supplied by the researcher. Pagination
    follows website order: this is a convenience sample, not a random sample.
    """
    if not products:
        raise ValueError('Provide actual product links first.')
    if not 1 <= limit_per_industry <= 100 or not 1 <= max_pages <= 10:
        raise ValueError('Pilot cap: <=100 reviews/industry, <=10 pages/product.')
    for product in products:
        product_ids(product['url'])
        if product['industry'] not in ('fashion', 'beauty') or not product.get('product_name', '').strip():
            raise ValueError('Each product needs industry and product_name.')
    excluded = set()
    if snapshot is not None:
        snapshot = Path(snapshot)
        for split in ('train', 'validation', 'test'):
            path = snapshot / f'{split}.jsonl'
            if not path.is_file():
                raise ValueError(f'Missing public snapshot: {path}')
            with path.open(encoding='utf-8') as stream:
                for line in stream:
                    excluded.add(fingerprint(json.loads(line)['text']))
    output = Path(output)
    output.mkdir(parents=True, exist_ok=False)
    request_json = request_json or fetch_json
    report = {'status': 'started', 'target_per_industry': limit_per_industry,
              'products': products, 'sampling': 'website order, bounded pages; convenience sample',
              'public_exact_overlap_checked': snapshot is not None,
              'near_duplicates_checked': False, 'excluded_public': 0, 'duplicates': 0,
              'empty_comments': 0, 'counts': {}, 'completed_products': 0}
    rows, seen_ids, seen_text = [], set(), set()
    counts = Counter()
    failure = None
    try:
        delay = (robots_check or check_robots)()
        for product in products:
            industry = product['industry']
            shop, item = product_ids(product['url'])
            for page in range(max_pages):
                if counts[industry] >= limit_per_industry:
                    break
                sleep(delay)
                url = ENDPOINT + '?' + urlencode({'shopid': shop, 'itemid': item,
                      'limit': 20, 'offset': page * 20, 'filter': 0, 'type': 0})
                payload = request_json(url)
                if not isinstance(payload, dict) or payload.get('error') not in (None, 0):
                    raise CollectionStopped('API returned an error/challenge; stop.')
                data = payload.get('data')
                ratings = data.get('ratings') if isinstance(data, dict) else None
                if not isinstance(ratings, list):
                    raise CollectionStopped('Unexpected review schema; inspect before continuing.')
                if not ratings:
                    break
                for rating in ratings:
                    if not isinstance(rating, dict):
                        raise CollectionStopped('Invalid review row.')
                    text = rating.get('comment')
                    if not isinstance(text, str) or not text.strip():
                        report['empty_comments'] += 1
                        continue
                    review_id = rating.get('cmtid')
                    if review_id is None:
                        raise CollectionStopped('Missing review ID; inspect schema.')
                    text_hash = fingerprint(text)
                    key = f'shopee:{shop}:{item}:{review_id}'
                    if text_hash in excluded:
                        report['excluded_public'] += 1
                        continue
                    if key in seen_ids or text_hash in seen_text:
                        report['duplicates'] += 1
                        continue
                    seen_ids.add(key)
                    seen_text.add(text_hash)
                    rows.append({'id': key, 'source': 'shopee', 'industry': industry,
                        'product_url': f'https://shopee.vn/product/{shop}/{item}',
                        'product_group': f'shopee:{shop}:{item}',
                        'product_name': product['product_name'], 'review_id': str(review_id),
                        'text': text, 'text_hash': text_hash,
                        'rating': rating.get('rating_star'), 'review_timestamp': rating.get('ctime'),
                        'collected_at': datetime.now(timezone.utc).isoformat(),
                        'provenance': 'real', 'gold': False})
                    counts[industry] += 1
                    if counts[industry] >= limit_per_industry:
                        break
            report['completed_products'] += 1
        report['status'] = 'finished'
    except CollectionStopped as error:
        failure = str(error)
        report.update(status='stopped', reason=failure)
    finally:
        report['counts'] = dict(counts)
        report['targets_met'] = all(counts[d] >= limit_per_industry for d in ('fashion', 'beauty'))
        (output / 'reviews_unlabeled.jsonl').write_text(
            ''.join(json.dumps(r, ensure_ascii=False) + '\n' for r in rows), encoding='utf-8')
        # Author fields are absent, but free text can still contain contact details.
        report['text_privacy_review_required'] = True
        (output / 'collection_report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
        fields = ['id', 'source', 'industry', 'product_group', 'product_url', 'text',
                  'privacy_checked', 'annotator_a', 'annotator_b', 'adjudicator'] + ASPECTS
        with (output / 'annotation_draft.csv').open('w', encoding='utf-8-sig', newline='') as stream:
            writer = csv.DictWriter(stream, fieldnames=fields, extrasaction='ignore')
            writer.writeheader()
            for row in rows:
                # Prevent spreadsheet formulas while preserving raw JSONL text.
                draft = {k: ("'" + v if isinstance(v, str) and v.lstrip().startswith(('=', '+', '-', '@')) else v)
                         for k, v in row.items()}
                writer.writerow(draft)
    if failure:
        raise CollectionStopped(f'{failure} Partial outputs saved in {output}')
    return report
