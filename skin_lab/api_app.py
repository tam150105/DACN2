"""Separate comparison app. Never auto-send an uploaded image to an external API."""
import sys
import json
import time
import hashlib
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import streamlit as st
from skin_lab.core import decode_image, face_crop, registry, load_classifier, classify
from skin_lab.external import observe, api_key, ALLOWED_MODELS, ExternalError

st.set_page_config(page_title="Mây · API và model local", page_icon="🪞", layout="wide")
st.title("So sánh API và model local")
st.write("Dùng cùng vùng mặt để thử: Gemini mô tả ảnh; checkpoint local phân loại ảnh. Hai đầu ra không có cùng thang đo để so điểm trực tiếp.")
st.markdown("[Mở bản chỉ dùng model local](http://127.0.0.1:8502) · [Giá và Free Tier Gemini](https://ai.google.dev/gemini-api/docs/pricing) · [YouCam dùng thử chuyên da](https://yce.perfectcorp.com/ai-api)")
st.warning("Gemini là AI đọc ảnh thông thường, chưa phải model phân tích da chuyên dụng. Không đo độ ẩm/độ dầu hay tạo điểm sức khỏe da. Free Tier tùy dự án và quota; trang này không kiểm tra được gói thanh toán của key.")


@st.cache_resource(max_entries=3)
def cached(key):
    return load_classifier(key)


upload = st.file_uploader("Chọn ảnh để so sánh (chưa gửi tới Google)", type=["jpg", "jpeg", "png", "webp"])
manual = st.checkbox("Ảnh đã tự cắt, chỉ chứa một khuôn mặt")
model = st.selectbox("Model API", ALLOWED_MODELS)
crop = None
if upload:
    try:
        crop, _, warnings = face_crop(decode_image(upload.getvalue()), manual)
        st.image(crop, caption="Chỉ vùng mặt này được gửi nếu bạn nhấn nút gửi tới Google", width=240)
        for warning in warnings:
            st.warning(warning)
    except ValueError as exc:
        st.error(str(exc))
signature = (hashlib.sha256(upload.getvalue()).hexdigest() if upload else None, manual, model)
if st.session_state.get("signature") != signature:
    for key in ("local", "external", "local_errors"):
        st.session_state.pop(key, None)
    st.session_state["signature"] = signature

local_col, api_col = st.columns(2, gap="large")
with local_col:
    st.subheader("Model trên máy")
    st.caption("Không gửi ảnh ra ngoài. Chạy ba checkpoint đã tải trên ổ E.")
    if st.button("Chạy model local", disabled=crop is None):
        results, errors = {}, {}
        with st.spinner("Đang chạy ba model…"):
            for key in registry():
                try:
                    results[key] = classify(key, crop, cached(key))
                except Exception:
                    errors[key] = "Không chạy được checkpoint local; xem Skin Lab README."
        st.session_state["local"], st.session_state["local_errors"] = results, errors
    for key, result in st.session_state.get("local", {}).items():
        st.markdown("**" + registry()[key]["name"] + "**")
        st.table([{"Nhãn": p["label"], "Xác suất (%)": round(p["probability"]*100, 2)} for p in result["predictions"]])
    for error in st.session_state.get("local_errors", {}).values():
        st.error(error)

with api_col:
    st.subheader("Gemini qua API")
    st.caption("Đã có key ở phía Python." if api_key() else "Chưa có key; đặt SKIN_GEMINI_API_KEY trong skin_lab/.env, không gửi key vào chat.")
    st.info("Vùng mặt đã xem trước sẽ được gửi đến Google Gemini để mô tả. Với Free Tier, Google ghi nội dung có thể được dùng cải thiện sản phẩm. Không lưu ảnh vào MongoDB.")
    consent = st.checkbox("Tôi đồng ý gửi vùng ảnh này tới Google Gemini", key="api_consent")
    free = st.checkbox("Tôi đã kiểm tra dự án/key có Free Tier và còn hạn mức miễn phí", key="free_confirmed")
    st.caption("Xác nhận trên do bạn kiểm tra trong AI Studio, không phải bảo đảm miễn phí từ ứng dụng. Không tự động gọi lại hoặc đổi sang dịch vụ trả phí.")
    cooldown = time.time() - st.session_state.get("last_api", 0) < 15
    if st.button("Gửi ảnh tới Google để phân tích", type="primary", disabled=crop is None or not api_key() or not consent or not free or cooldown):
        st.session_state["last_api"] = time.time()
        st.session_state.pop("external", None)
        with st.spinner("Đang chờ Gemini…"):
            try:
                st.session_state["external"] = observe(crop, model, consent=consent, free_tier_confirmed=free)
            except ExternalError as exc:
                st.error(str(exc))
    external = st.session_state.get("external")
    if external:
        report = external["report"]
        st.write(report["image_quality"])
        st.write(report["summary"])
        for row in report["observations"]:
            st.markdown(f"**{row['feature'].capitalize()} — {row['status']}**")
            st.write(row["description"])
        st.caption(report["limitations"])
        st.caption("Kết quả AI đọc ảnh, không phải phép đo hay chẩn đoán. Không thấy rõ không có nghĩa là không có vấn đề.")

if st.session_state.get("local") or st.session_state.get("external"):
    st.download_button("Tải báo cáo so sánh JSON (không ảnh/key)", json.dumps({
        "local": st.session_state.get("local"), "external": st.session_state.get("external"),
        "comparable_scores": False}, ensure_ascii=False, indent=2), file_name="may-skin-comparison.json", mime="application/json")
