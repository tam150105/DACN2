"""Run: python -m streamlit run skin_lab/app.py --server.address 127.0.0.1 --server.port 8502"""
import sys
import json
import time
from pathlib import Path
from datetime import datetime, timezone

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import streamlit as st
from skin_lab.core import registry, decode_image, face_crop, face_regions, classify, load_classifier, MODEL_ROOT
from skin_lab.scanner import CSS, scan_html, workflow_html
from skin_lab.camera import camera_capture
from skin_lab.research import RESEARCH, ready, load_research, infer_research

st.set_page_config(page_title="Mây · Thử model da mặt", page_icon="🪞", layout="wide")
st.markdown("""<style>
.stApp {background:#fcfbfe} h1,h2,h3 {color:#46335f} .block-container {max-width:1220px}
div.stButton>button[kind=primary] {background:#6846ac;border-color:#6846ac}
@media(max-width:800px){[data-testid="column"]{width:100%!important;flex:1 1 100%!important;min-width:0!important}.block-container{padding-left:24px;padding-right:24px}.may-workflow{font-size:12px;gap:12px}}
</style>""", unsafe_allow_html=True)
st.markdown(CSS, unsafe_allow_html=True)
st.caption("Mây / Phòng thử nghiệm thị giác")
st.title("Thử model da mặt")
st.write("Thử DINOv3 đa tác vụ để ước lượng mức độ và số nốt mụn; so sánh với Acne-LDS và xem vùng nếp nhăn từ U-Net FFHQ. Không cần train lại.")
st.info("Ảnh được gửi tới máy tính chạy Skin Lab để xử lý, không gửi tới Gemini hay Hugging Face. Không lưu ảnh vào MongoDB. Kết quả chưa được kiểm chứng lâm sàng và không dùng để chẩn đoán.")


@st.cache_resource(max_entries=3, show_spinner=False)
def cached_model(key):
    return load_research(key) if key in RESEARCH else load_classifier(key)


models = {**RESEARCH, **registry()}
with st.expander("Model, nguồn và giới hạn", expanded=False):
    for key, info in models.items():
        url = info.get('url', 'https://huggingface.co/' + info['repo'])
        st.markdown(f"**{info['name']}** — [{info['repo']}]({url}) · {info['license']}")
        st.caption(info["limitation"])
    st.write("Bản nghiên cứu chạy local trên CPU. Acne-LDS dùng checkpoint fold 0; chưa xác nhận lại chỉ số bài báo trên máy này. Không suy ra độ ẩm, độ đàn hồi hay điểm sức khỏe da.")

mode = st.radio("Nguồn ảnh", ["Chụp camera", "Tải ảnh"], horizontal=True)
workflow_slot = st.empty()
generation = st.session_state.get("upload_generation", 0)
camera_image = None
if mode == "Chụp camera":
    st.caption("Nhìn thẳng và giữ mặt trong khung để chụp. Sau khi chụp, kiểm tra vùng mặt ở bên dưới rồi nhấn phân tích.")
    try:
        camera_image = camera_capture(key=f"face_capture_{generation}")
    except ValueError as exc:
        st.error(str(exc))
left, right = st.columns([1, 1.15], gap="large")
with left:
    st.subheader("Ảnh phân tích")
    if mode == "Chụp camera":
        upload = camera_image
    else:
        upload = st.file_uploader("Chọn ảnh chính diện, không filter", type=["jpg", "jpeg", "png", "webp"], key=f"upload_{generation}")
    with st.expander("Tùy chọn phân tích", expanded=False):
        manual = st.checkbox("Bỏ tự cắt mặt — ảnh của tôi đã cắt sát vùng mặt", value=False)
        selected = st.multiselect("Model muốn thử", list(models), default=list(RESEARCH), format_func=lambda k: models[k]["name"])
        preview_scan = st.checkbox("Xem thử hiệu ứng xử lý", value=False)
        st.caption("Lưới camera hỗ trợ căn mặt. Hiệu ứng chờ không thể hiện vùng tổn thương.")
    image = crop = None
    landmarks = getattr(upload, 'face_landmarks', None) if upload else None
    region_boxes = {}
    if upload:
        try:
            image = decode_image(upload.getvalue())
            crop, box, warnings = face_crop(image, manual, landmarks=landmarks)
            region_boxes = face_regions(image, landmarks, box)
            for warning in warnings:
                st.warning(warning)
        except ValueError as exc:
            st.error(str(exc))
    # Clear old predictions when image, crop mode, or model selection changes.
    signature = (upload.getvalue() if upload else None, mode, manual, tuple(selected),
                 json.dumps(landmarks, separators=(',', ':')) if landmarks is not None else None)
    if st.session_state.get("input_signature") != signature:
        st.session_state.pop("report", None)
        st.session_state.pop("research_images", None)
        st.session_state["input_signature"] = signature
    missing = [models[k]["name"] for k in selected if not (ready(k) if k in RESEARCH else (MODEL_ROOT/k/"model.safetensors").exists())]
    if missing:
        st.warning("Chưa tải checkpoint: " + ", ".join(missing))
        st.caption("Checkpoint nghiên cứu: xem skin_lab/README.md. Model cũ: python -m skin_lab.download.")
    scan_slot = st.empty()
    if preview_scan:
        scan_slot.markdown(scan_html(crop, 'Xem thử hiệu ứng · chưa chạy model', state='running'), unsafe_allow_html=True)
    elif crop is not None:
        finished = bool(st.session_state.get('report'))
        scan_slot.markdown(scan_html(crop, 'Đã phân tích ảnh' if finished else 'Ảnh sẵn sàng',
                                    state='complete' if finished else 'ready'), unsafe_allow_html=True)
    if crop is not None and landmarks is not None and not manual:
        st.caption('Ảnh được cắt theo điểm khuôn mặt; giữ trán và cằm, giảm nền hai bên.')
    workflow_slot.markdown(workflow_html(2 if st.session_state.get('report') else 1 if crop is not None else 0), unsafe_allow_html=True)
    run = st.button("Phân tích ảnh bằng model đã chọn", type="primary", disabled=crop is None or not selected or bool(missing))
    retake = st.button("Chụp lại / xóa ảnh", disabled=upload is None)
    if retake:
        st.session_state.clear()
        st.session_state["upload_generation"] = generation + 1
        rerun = st.rerun if hasattr(st, "rerun") else st.experimental_rerun
        rerun()

with right:
    st.subheader("Kết quả từng model")
    if run:
        workflow_slot.markdown(workflow_html(1), unsafe_allow_html=True)
        report = {"created_at": datetime.now(timezone.utc).isoformat(), "input_size": crop.size,
                  "crop_box": box, "face_detection": "user_cropped" if manual else "mediapipe_landmarks" if landmarks is not None else "opencv_haar",
                  "display_regions": region_boxes,
                  "results": {}, "errors": {}, "notice": "Unvalidated image classifiers; probabilities are not accuracy or physical skin measurements."}
        research_images = {}
        progress = st.progress(0, text="Chuẩn bị model local…")
        for index, key in enumerate(selected):
            scan_slot.markdown(scan_html(crop, "Đang chạy " + models[key]["name"] + "…", state='running'), unsafe_allow_html=True)
            with st.spinner("Đang chạy " + models[key]["name"] + "…"):
                started = time.perf_counter()
                try:
                    if key in RESEARCH:
                        result, assets = infer_research(key, crop, cached_model(key))
                        if assets:
                            research_images[key] = assets
                    else:
                        result = classify(key, crop, cached_model(key))
                    result["seconds"] = round(time.perf_counter()-started, 2)
                    report["results"][key] = result
                except Exception as exc:
                    report["errors"][key] = "Không chạy được model: " + str(exc)[:400]
            progress.progress((index+1)/len(selected), text=f"Đã xử lý {index+1}/{len(selected)} model")
        scan_slot.markdown(scan_html(crop, 'Đã xử lý ảnh', state='complete'), unsafe_allow_html=True)
        workflow_slot.markdown(workflow_html(2), unsafe_allow_html=True)
        progress.empty()
        st.session_state["report"] = report
        st.session_state["research_images"] = research_images
    report = st.session_state.get("report")
    if not report:
        st.write("Chọn ảnh và nhấn phân tích để xem dự đoán thật; không có điểm mẫu tự điền.")
        st.caption("Nên thử cùng một khuôn mặt với ánh sáng khác nhau để quan sát độ ổn định. Không dùng filter hoặc trang điểm khi so sánh.")
    else:
        for key, result in report["results"].items():
            st.markdown("### " + models[key]["name"])
            if result.get('kind') == 'wrinkle_segmentation':
                assets = st.session_state.get('research_images', {}).get(key)
                if assets:
                    st.image(assets['overlay'], caption="Vùng hồng: nếp nhăn U-Net dự đoán trên vùng mặt đã cắt", use_column_width=True)
                    with st.expander('Xem mask nhị phân'):
                        st.image(assets['mask'], use_column_width=True)
                    if report.get('display_regions'):
                        with st.expander('Xem gần vùng trán và quanh mắt'):
                            st.caption('Phóng to từ cùng một mask U-Net. Chưa có điểm mức độ riêng cho từng vùng.')
                            tabs = st.tabs(list(report['display_regions']))
                            for tab, (name, region) in zip(tabs, report['display_regions'].items()):
                                with tab:
                                    st.image(assets['overlay'].crop(tuple(region)), caption=name,
                                             use_column_width=True)
                st.caption('Chạy ở 1024 × 1024 · Không chuyển diện tích mask thành điểm tuổi/độ sâu nếp nhăn.')
            else:
                st.write("Dự đoán ưu tiên của model: **" + result["predictions"][0]["label"] + "**")
                st.dataframe([{"Nhãn gốc của model": p["label"], "Xác suất (%)": round(p["probability"]*100, 2)} for p in result["predictions"]], hide_index=True, use_container_width=True)
                if result.get('kind') == 'acne_grading':
                    st.caption(f"Ước lượng nhánh đếm: {result['estimated_count']} · không phải đếm nốt trực tiếp trên mask.")
                    st.warning('Acne-LDS không có lớp không mụn. Không dùng mức dự đoán này để kết luận một ảnh da sạch có mụn.')
                elif result.get('kind') == 'acne_dinov3':
                    st.metric('Số nốt ước lượng · trung bình 4 lượt', f"{result['estimated_count']:.1f}")
                    st.caption('512 × 512 · TTA: ảnh gốc, lật ngang, xoay ±5°. Số nốt lấy từ tổng mật độ; không phải khoanh và đếm từng nốt.')
                    st.caption('Ba lớp: nhẹ (0–5), vừa (6–20), nặng (từ 21) theo nhãn tác giả. Lớp nhẹ không khẳng định có mụn.')
            st.caption(result["limitation"])
            st.caption(f"{result['seconds']} giây · revision {result['revision'][:12]}")
        for key, error in report["errors"].items():
            st.error(models[key]["name"] + ": " + error)
        st.caption("Xác suất không phải độ chính xác trên ảnh này. Đây là thử nghiệm model, chưa dùng kết quả để tự động tư vấn điều trị.")
        st.download_button("Tải kết quả JSON (không kèm ảnh)", json.dumps(report, ensure_ascii=False, indent=2), file_name="may-skin-model-test.json", mime="application/json")
        if st.button("Xóa ảnh và kết quả khỏi phiên thử"):
            st.session_state.clear()
            st.session_state["upload_generation"] = generation + 1
            rerun = st.rerun if hasattr(st, "rerun") else st.experimental_rerun
            rerun()
