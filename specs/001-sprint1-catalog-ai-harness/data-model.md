# Phase 1 Data Model: Sprint 1 — Multi-Channel Catalog & 7-Layer AI Harness

Ngày lập: 15/11/2026 (cập nhật 18/11/2026 theo `D-034` MongoDB/Mongoose & `D-035`). Đặc tả các thực thể CSDL cho `DAC-1` để cả 3 thành viên Full-stack (`TV1`, `TV2`, `TV3`) dùng chung.

---

## 1. Sơ đồ quan hệ thực thể (ERD — Sprint 1 Slice)

```mermaid
erDiagram
    USER ||--o| SHOP : "owns (1 Seller owns 1 Shop)"
    SHOP ||--o{ PRODUCT : "lists"
    PRODUCT ||--|{ PRODUCT_VARIANT : "has SKUs"

    USER {
        uuid id PK
        string email UK "NOT NULL"
        string passwordHash "NOT NULL"
        string fullName "NOT NULL"
        enum role "BUYER | SELLER | ADMIN"
        timestamp createdAt
    }

    SHOP {
        uuid id PK
        uuid ownerId FK "UK, NOT NULL -> USER.id"
        string name "NOT NULL, max 120 chars"
        text description "nullable"
        text policyAndPromotions "NOT NULL, default '' (nguồn RAG/Tool cho AI Harness)"
        enum status "ACTIVE | INACTIVE | SUSPENDED"
        timestamp updatedAt
    }

    PRODUCT {
        uuid id PK
        uuid shopId FK "NOT NULL -> SHOP.id"
        enum category "FASHION | LIPSTICK | SKINCARE"
        string name "NOT NULL, max 200 chars"
        text description "NOT NULL"
        enum status "ACTIVE | INACTIVE"
        int version "NOT NULL, default 1 (optimistic locking)"
        timestamp updatedAt
    }

    PRODUCT_VARIANT {
        uuid id PK
        uuid productId FK "NOT NULL -> PRODUCT.id"
        string skuCode "NOT NULL, unique per shop"
        jsonb attributes "e.g. {color, size, shade, volume}"
        decimal sellingPrice "NOT NULL, > 0"
        int stock "NOT NULL, >= 0"
        int version "NOT NULL, default 1"
    }
```

---

## 2. Ràng buộc dữ liệu & Quy tắc kiểm tra (Validation Rules)

1. **`USER`**:
   - `role`: thuộc tập `['BUYER', 'SELLER', 'ADMIN']`.
   - `email`: duy nhất, định dạng email chuẩn.

2. **`SHOP`**:
   - `ownerId`: gắn từ phiên đăng nhập của `SELLER` (`BR-CAT-01`). Mỗi `SELLER` sở hữu tối đa 1 `SHOP`.
   - `policyAndPromotions`: lưu chính sách đổi trả và các chương trình khuyến mãi đang áp dụng thực tế của shop. Nếu shop không có khuyến mãi, trường này ghi rõ `"Hiện không có chương trình giảm giá đặc biệt"` để RAG/Tool của AI Harness đối chiếu (`BR-AH-02`).

3. **`PRODUCT`**:
   - `category`: bắt buộc thuộc 1 trong 3 ngành MVP: `'FASHION'` (Thời trang), `'LIPSTICK'` (Son môi), `'SKINCARE'` (Chăm sóc da).
   - Chỉ hiển thị trên Catalog công khai (Web/Mobile/AI Buyer Tool) khi cả ` SHOP.status == 'ACTIVE'` và `PRODUCT.status == 'ACTIVE'` (`BR-CAT-03`).

4. **`PRODUCT_VARIANT` (SKU)**:
   - `sellingPrice > 0`, `stock >= 0`.
   - Không cho phép trùng `skuCode` trong cùng một `shopId`.
   - **Quy tắc bảo mật `BR-CAT-02` (`D-035`)**:
     - `PublicSkuDto`: `{ id, skuCode, attributes, sellingPrice, stock }` — chỉ hiển thị cho sản phẩm `ACTIVE` của shop `ACTIVE`.
     - `SellerSkuDto`: `{ id, skuCode, attributes, sellingPrice, stock, version }` — kèm trạng thái `ACTIVE/INACTIVE` chỉ trả về khi `req.user.sub === shop.ownerId`.
