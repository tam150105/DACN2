from src.harness.tools_rag import CatalogRagTools, FALLBACK_PRODUCTS


class FixtureCollection:
    def __init__(self, rows):
        self.rows = rows

    def find(self, query, projection=None):
        def matches(row):
            for field, condition in query.items():
                value = row.get(field)
                if isinstance(condition, dict):
                    if "$ne" in condition and value == condition["$ne"]:
                        return False
                    if "$in" in condition and value not in condition["$in"]:
                        return False
                    if "$exists" in condition and (field in row) != condition["$exists"]:
                        return False
                elif value != condition:
                    return False
            return True

        return [row for row in self.rows if matches(row)]

    def find_one(self, query):
        return next(iter(self.find(query)), None)


def test_buyer_catalog_filters_admin_restrictions_without_using_stale_seed(monkeypatch):
    fallback_id = FALLBACK_PRODUCTS[0]["id"]
    products = [
        {"_id": fallback_id, "shopId": "active-shop", "adminRestricted": True},
        {"_id": "blocked-shop-product", "shopId": "blocked-shop"},
        {"_id": "visible-product", "shopId": "active-shop"},
    ]
    for product in products:
        product.update(status="ACTIVE", name="fixture product", visualEmbedding=[1.0], variants=[])
    database = {
        "products": FixtureCollection(products),
        "shops": FixtureCollection([
            {"_id": "active-shop", "name": "Active shop", "status": "ACTIVE"},
            {"_id": "blocked-shop", "name": "Blocked shop", "status": "ACTIVE", "adminRestricted": True},
        ]),
    }
    catalog = CatalogRagTools()
    monkeypatch.setattr(catalog, "_get_db", lambda: database)

    assert catalog.get_product_by_id(fallback_id) is None
    assert catalog.get_product_by_id("blocked-shop-product") is None
    assert catalog.get_product_by_id("visible-product")["id"] == "visible-product"
    assert [result["id"] for result in catalog.search_public_products("fixture")] == ["visible-product"]
    assert [result["id"] for _, result in catalog.search_by_visual_embedding([1.0])] == ["visible-product"]
