import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import {
  CheckCircle,
  FloppyDisk,
  Lightning,
  MapPin,
  Storefront,
  Truck,
  UploadSimple,
  WarningCircle,
} from '@phosphor-icons/react';
import {
  autocompletePlaces,
  geocodePlace,
  PlacePredictionDto,
  VN_PROVINCE_OPTIONS,
} from '../../services/orderApi';
import {
  SellerShopDto,
  updateMyShop,
  uploadSellerMedia,
} from '../../services/sellerApi';

interface SellerSettingsTabProps {
  token: string;
  shop: SellerShopDto | null;
  focusMode: 'settings' | 'shipping_settings';
  onSaved: () => Promise<void>;
}

export function SellerSettingsTab({
  token,
  shop,
  focusMode,
  onSaved,
}: SellerSettingsTabProps) {
  const [name, setName] = useState(shop?.name ?? '');
  const [description, setDescription] = useState(shop?.description ?? '');
  const [policyAndPromotions, setPolicyAndPromotions] = useState(
    shop?.policyAndPromotions ?? '',
  );
  const [contactPhone, setContactPhone] = useState(shop?.contactPhone ?? '');
  const [logoUrl, setLogoUrl] = useState(shop?.logoUrl ?? '');
  const [coverUrl, setCoverUrl] = useState(shop?.coverUrl ?? '');

  const [standardEnabled, setStandardEnabled] = useState(
    shop?.shippingChannels?.standardEnabled ?? true,
  );
  const [expressEnabled, setExpressEnabled] = useState(
    shop?.shippingChannels?.expressEnabled ?? true,
  );

  const [pickupAddressLine, setPickupAddressLine] = useState(
    shop?.pickupAddress?.addressLine ?? '470 Trần Đại Nghĩa, Ngũ Hành Sơn, Đà Nẵng',
  );
  const [pickupProvince, setPickupProvince] = useState(
    shop?.pickupAddress?.province ?? 'Đà Nẵng',
  );
  const [pickupLat, setPickupLat] = useState<number | null>(
    shop?.pickupAddress?.lat ?? 15.97526,
  );
  const [pickupLng, setPickupLng] = useState<number | null>(
    shop?.pickupAddress?.lng ?? 108.253227,
  );

  const [geoQuery, setGeoQuery] = useState('');
  const [predictions, setPredictions] = useState<PlacePredictionDto[]>([]);
  const [searchingGeo, setSearchingGeo] = useState(false);

  const [uploadingAsset, setUploadingAsset] = useState<'logo' | 'cover' | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  useEffect(() => {
    if (!shop) return;
    setName(shop.name);
    setDescription(shop.description ?? '');
    setPolicyAndPromotions(shop.policyAndPromotions ?? '');
    setContactPhone(shop.contactPhone ?? '');
    setLogoUrl(shop.logoUrl ?? '');
    setCoverUrl(shop.coverUrl ?? '');
    setStandardEnabled(shop.shippingChannels?.standardEnabled ?? true);
    setExpressEnabled(shop.shippingChannels?.expressEnabled ?? true);
    if (shop.pickupAddress) {
      setPickupAddressLine(shop.pickupAddress.addressLine || '');
      setPickupProvince(shop.pickupAddress.province || 'Đà Nẵng');
      setPickupLat(shop.pickupAddress.lat ?? null);
      setPickupLng(shop.pickupAddress.lng ?? null);
    }
  }, [shop]);

  useEffect(() => {
    const q = geoQuery.trim();
    if (q.length < 3) {
      setPredictions([]);
      return;
    }
    const timer = setTimeout(() => {
      setSearchingGeo(true);
      void autocompletePlaces(q)
        .then((res) => setPredictions(res.predictions))
        .catch(() => setPredictions([]))
        .finally(() => setSearchingGeo(false));
    }, 320);
    return () => clearTimeout(timer);
  }, [geoQuery]);

  async function handleSelectPlace(place: PlacePredictionDto) {
    setSearchingGeo(true);
    try {
      const geo = await geocodePlace({ placeId: place.placeId });
      setPickupAddressLine(geo.addressLine || place.description);
      if (geo.province) setPickupProvince(geo.province);
      setPickupLat(geo.lat);
      setPickupLng(geo.lng);
      setPredictions([]);
      setGeoQuery('');
    } finally {
      setSearchingGeo(false);
    }
  }

  async function handleUploadShopImage(
    e: ChangeEvent<HTMLInputElement>,
    kind: 'logo' | 'cover',
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAsset(kind);
    setFeedback(null);
    try {
      const res = await uploadSellerMedia(token, file, 'shops');
      if (kind === 'logo') setLogoUrl(res.url);
      else setCoverUrl(res.url);
      setFeedback({ type: 'ok', text: 'Đã tải ảnh lên Cloudflare R2 thành công!' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Tải ảnh R2 thất bại.',
      });
    } finally {
      setUploadingAsset(null);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await updateMyShop(token, {
        name: name.trim(),
        description: description.trim() || null,
        policyAndPromotions: policyAndPromotions.trim(),
        logoUrl: logoUrl.trim() || null,
        coverUrl: coverUrl.trim() || null,
        contactPhone: contactPhone.trim() || null,
        shippingChannels: {
          standardEnabled,
          expressEnabled,
        },
        pickupAddress: {
          addressLine: pickupAddressLine.trim(),
          province: pickupProvince,
          lat: pickupLat,
          lng: pickupLng,
        },
      });
      await onSaved();
      setFeedback({
        type: 'ok',
        text: 'Đã lưu Hồ sơ Gian hàng, Kênh vận chuyển & Tọa độ kho lấy hàng!',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Lưu cài đặt shop thất bại.',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="sc-stack-col">
      {feedback && (
        <div
          className={`sc-alert ${feedback.type === 'ok' ? 'is-ok' : 'is-err'}`}
          role="status"
        >
          {feedback.type === 'ok' ? (
            <CheckCircle size={17} weight="fill" />
          ) : (
            <WarningCircle size={17} weight="fill" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {focusMode === 'settings' && (
        <section className="sc-panel">
          <div className="sc-panel-head">
            <div>
              <h2>
                <Storefront size={18} weight="duotone" color="#e11d48" /> Hồ sơ Gian hàng &amp;
                Chính sách
              </h2>
              <p>Thông tin công khai hiển thị trên Trang chủ Shop và làm sự thật cho AI</p>
            </div>
          </div>

          <div className="sc-form-grid">
            <div className="sc-field">
              <label htmlFor="shop-set-name">Tên Gian hàng *</label>
              <input
                id="shop-set-name"
                required
                className="sc-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="sc-field">
              <label htmlFor="shop-set-phone">Hotline CSKH Shop</label>
              <input
                id="shop-set-phone"
                className="sc-input"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="VD: 1900 2727 37"
              />
            </div>

            <div className="sc-field">
              <label>Logo Gian hàng (R2)</label>
              <div className="sc-inline-upload">
                <input
                  className="sc-input"
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="URL logo..."
                />
                <label className="seller-refresh-btn">
                  <UploadSimple size={14} weight="bold" />
                  {uploadingAsset === 'logo' ? '...' : 'Tải R2'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={(e) => void handleUploadShopImage(e, 'logo')}
                  />
                </label>
              </div>
            </div>

            <div className="sc-field">
              <label>Ảnh bìa Shop (R2)</label>
              <div className="sc-inline-upload">
                <input
                  className="sc-input"
                  value={coverUrl}
                  onChange={(e) => setCoverUrl(e.target.value)}
                  placeholder="URL ảnh bìa..."
                />
                <label className="seller-refresh-btn">
                  <UploadSimple size={14} weight="bold" />
                  {uploadingAsset === 'cover' ? '...' : 'Tải R2'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={(e) => void handleUploadShopImage(e, 'cover')}
                  />
                </label>
              </div>
            </div>

            <div className="sc-field is-full">
              <label htmlFor="shop-set-desc">Giới thiệu ngắn gọn Gian hàng</label>
              <textarea
                id="shop-set-desc"
                rows={2}
                className="sc-textarea"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="sc-field is-full">
              <label htmlFor="shop-set-policy">Chính sách &amp; Khuyến mãi chính thức *</label>
              <textarea
                id="shop-set-policy"
                required
                rows={3}
                className="sc-textarea"
                value={policyAndPromotions}
                onChange={(e) => setPolicyAndPromotions(e.target.value)}
              />
            </div>
          </div>
        </section>
      )}

      {/* Shipping Channels Switches */}
      <section className="sc-panel">
        <div className="sc-panel-head">
          <div>
            <h2>
              <Truck size={18} weight="duotone" color="#e11d48" /> Cài đặt Kênh Vận chuyển
              Shopee
            </h2>
            <p>Bật / tắt phương thức giao hàng khả dụng khi khách đặt đơn tại shop</p>
          </div>
        </div>

        <div className="sc-channel-toggles">
          <label className="sc-channel-card">
            <div>
              <strong>
                <Truck size={16} weight="duotone" /> Vận chuyển Tiêu chuẩn 3 Miền
              </strong>
              <span>Bảng phí 18.000₫ – 27.000₫ theo vùng 63 Tỉnh thành (Shopee Rule)</span>
            </div>
            <input
              type="checkbox"
              checked={standardEnabled}
              onChange={(e) => setStandardEnabled(e.target.checked)}
            />
          </label>

          <label className="sc-channel-card">
            <div>
              <strong>
                <Lightning size={16} weight="fill" color="#2563eb" /> Giao Hàng Hỏa tốc 2 Giờ
              </strong>
              <span>Áp dụng bán kính &le; 25 km từ kho shop (16.000₫ + 4.000₫/km)</span>
            </div>
            <input
              type="checkbox"
              checked={expressEnabled}
              onChange={(e) => setExpressEnabled(e.target.checked)}
            />
          </label>
        </div>
      </section>

      {/* Kho lấy hàng Autocomplete & GPS */}
      <section className="sc-panel">
        <div className="sc-panel-head">
          <div>
            <h2>
              <MapPin size={18} weight="fill" color="#2563eb" /> Địa chỉ Kho lấy hàng
            </h2>
            <p>Tọa độ kho được dùng để tính khoảng cách &amp; vẽ bản đồ giao hàng thực tế</p>
          </div>
          {pickupLat !== null && pickupLng !== null && (
            <code className="sc-code-pill">
              GPS: {pickupLat.toFixed(5)}, {pickupLng.toFixed(5)}
            </code>
          )}
        </div>

        <div className="sc-form-grid">
          <div className="sc-field is-full">
            <label htmlFor="shop-goong-search">Tìm địa chỉ kho nhanh</label>
            <input
              id="shop-goong-search"
              className="sc-input"
              value={geoQuery}
              onChange={(e) => setGeoQuery(e.target.value)}
              placeholder="Gõ tên đường, quận, tỉnh để lấy tọa độ chính xác..."
            />
            {searchingGeo && <small className="sc-muted-text">Đang tìm gợi ý địa chỉ...</small>}
            {predictions.length > 0 && (
              <div className="sc-geo-suggestions">
                {predictions.map((p) => (
                  <button
                    key={p.placeId}
                    type="button"
                    onClick={() => void handleSelectPlace(p)}
                  >
                    <strong>{p.mainText}</strong>
                    <span>{p.description}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="sc-field">
            <label htmlFor="shop-pick-line">Địa chỉ chi tiết kho *</label>
            <input
              id="shop-pick-line"
              required
              className="sc-input"
              value={pickupAddressLine}
              onChange={(e) => setPickupAddressLine(e.target.value)}
            />
          </div>

          <div className="sc-field">
            <label htmlFor="shop-pick-prov">Tỉnh / Thành phố kho *</label>
            <select
              id="shop-pick-prov"
              className="sc-input"
              value={pickupProvince}
              onChange={(e) => setPickupProvince(e.target.value)}
            >
              {VN_PROVINCE_OPTIONS.map((prov) => (
                <option key={prov} value={prov}>
                  {prov}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="submit" disabled={saving} className="seller-btn-primary">
          <FloppyDisk size={16} weight="bold" />
          {saving ? 'Đang lưu cài đặt...' : 'Lưu Hồ sơ & Cài đặt Vận chuyển'}
        </button>
      </div>
    </form>
  );
}
