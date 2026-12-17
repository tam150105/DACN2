# Hướng dẫn Cài đặt & Quy tắc Làm việc Chung (Dùng chung MongoDB cho 3 Thành viên)

Tài liệu dành cho **Tâm (`TV1`)**, **Nguyên (`TV2`)** và **Nghĩa (`TV3`)** khi làm việc trên sàn mới DACN2 (`apps/`).

---

## 1. Cấu trúc 4 Ngăn Độc lập (Ai cài thư viện ở đâu chỉ nằm ở đó)

> **Lưu ý (`D-023`, `D-034`):** Các thư mục cũ ở gốc (`backend/`, `frontend/`, `review_lab/`) là nguyên mẫu thử model cũ, **giữ nguyên không sửa**. Toàn bộ code của sàn mới nằm trong **`apps/`** và dùng **MongoDB (`@nestjs/mongoose`)**:

| Thư mục | Công nghệ | Người phụ trách chính (Sprint 1) | File quản lý thư viện riêng |
|---|---|---|---|
| `apps/backend/` | `NestJS` + `MongoDB (Mongoose)` | **Tâm (`TV1`)** *(Auth, Shop, Seller SKU)* & **Nguyên (`TV2`)** *(Public Catalog)* | `apps/backend/package.json` |
| `apps/web/` | `React` + `Vite` | **Tâm (`TV1`)** *(trang `pages/seller/`)* & **Nguyên (`TV2`)** *(trang `pages/buyer/`)* | `apps/web/package.json` |
| `apps/mobile/` | `React Native (Expo)` | **Nguyên (`TV2`)** *(App Android/iOS cho Người mua)* | `apps/mobile/package.json` |
| `apps/ai-service/` | `FastAPI` (`Python 3.11`) | **Nghĩa (`TV3`)** *(Model AI hiện tại + AI Harness 7 lớp)* | `apps/ai-service/requirements.txt` |

---

## 2. Cách Nối Chung 1 Database MongoDB cho Cả 3 Máy

1. **Tạo file môi trường `.env` từ file mẫu:**
   ```powershell
   Copy-Item .env.example .env
   ```
2. **Chọn 1 trong 2 cách nối MongoDB trong file `.env`:**
   - **Cách A — Dùng chung `MongoDB Atlas` trên Cloud (Khuyên dùng để 3 máy thấy dữ liệu của nhau ngay lập tức, không cần bật Docker):**
     Dán chung đường link `MONGODB_URI=mongodb+srv://...` của nhóm vào file `.env` trên máy của Tâm, Nguyên và Nghĩa.
   - **Cách B — Chạy MongoDB 7 + Redis 7 trên máy cá nhân qua Docker:**
     ```powershell
     docker compose up -d
     ```
     *(Giữ nguyên `MONGODB_URI=mongodb://localhost:27017/dacn2_marketplace` trong `.env`)*.

3. **Cài thư viện riêng cho ngăn mình làm:**
   - **Tâm / Nguyên (`backend`, `web`, `mobile`):** Dùng **Node.js 20 LTS** (`.nvmrc`). Vào đúng thư mục `cd apps/backend` (hoặc `apps/web`, `apps/mobile`) rồi chạy `npm install`.
   - **Nghĩa (`ai-service`):** Dùng **Python 3.11** (`.python-version`):
     ```powershell
     cd apps/ai-service
     python -m venv .venv
     .\.venv\Scripts\Activate.ps1
     pip install -r requirements.txt
     ```

---

## 3. Quy tắc Nhánh Git theo Mã thẻ Linear (`DAC-1` ➔ `DAC-10`)

1. **Không code trực tiếp trên nhánh `main`**.
2. Khi bắt đầu làm thẻ nào trên [Bảng Linear DACN2](https://linear.app/nghianee/team/DAC/issues), tạo nhánh theo đúng mã thẻ đó (`feat/dac-2-auth`, `feat/dac-5-public-catalog`, `feat/dac-8-absa-api`...).
3. Làm xong đẩy nhánh lên GitHub ➔ Chuyển thẻ sang **`In Review`** ➔ Người kiểm tra chéo (`Nguyên review Tâm`, `Nghĩa review Nguyên`, `Tâm review Nghĩa`) chạy test pass rồi mới gộp vào `main` và chuyển sang **`Done`**.
