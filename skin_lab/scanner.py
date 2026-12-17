"""Decorative scanner presentation. No health scores or tracking are generated here."""
import base64
import html
import io

# Keep the photographed face at its own aspect ratio. Only the processing beam
# moves: no decorative mesh or fixed oval pretending to follow the face.
CSS = """<style>
.may-scan {margin:0;overflow:hidden;border:1px solid #e4ddec;border-radius:16px;background:#f2eef6;max-width:540px}
.may-scan .photo {position:relative;overflow:hidden;max-height:540px;display:flex;justify-content:center;background:#ede8f2}
.may-scan img {display:block;width:100%;height:auto;max-height:540px;object-fit:contain}
.may-scan .sample-face {display:block;width:100%;max-height:460px;background:#ede8f2}
.may-scan figcaption {display:flex;gap:12px;align-items:center;background:#fff;padding:15px 18px;color:#46335f;font-size:14px;line-height:1.5;border-top:1px solid #e4ddec}
.may-scan figcaption small {display:block;color:#7e718b;font-size:12px;margin-top:3px}
.may-scan .scan-state {width:9px;height:9px;flex-shrink:0;border-radius:50%;background:#9475c7}
.may-scan.running .scan-state {animation:may-breathe 1.6s ease-in-out infinite}
.may-scan .sweep {position:absolute;left:0;right:0;height:1px;top:8%;background:#f9f4ff;box-shadow:0 0 10px 2px #bd9be68c;animation:may-sweep 3.2s ease-in-out infinite alternate;pointer-events:none}
.may-scan .sweep::after {content:'';position:absolute;left:0;right:0;bottom:0;height:48px;background:linear-gradient(transparent,#cbb1e82b)}
.may-scan.complete .scan-state {background:#5c866e}
.may-workflow {display:flex;gap:0;margin:12px 0 24px;color:#8a7d94;font-size:14px}
.may-workflow span {flex:1;padding:12px 0;border-bottom:2px solid #e9e3ef}
.may-workflow span.active {color:#6846ac;font-weight:600;border-color:#9475c7}
.may-workflow span.done {color:#5c866e;border-color:#aec6b6}
@keyframes may-sweep {from{top:8%}to{top:92%}}
@keyframes may-breathe {50%{opacity:.35}}
@media(prefers-reduced-motion:reduce){.may-scan .sweep,.may-scan.running .scan-state{animation:none}.may-scan .sweep{top:50%}}
</style>"""


def scan_html(image=None, status="Ảnh sẵn sàng", state="ready"):
    if image is not None:
        buffer = io.BytesIO()
        preview = image.copy().convert("RGB")
        preview.thumbnail((600, 600))
        preview.save(buffer, format="JPEG", quality=85)
        source = base64.b64encode(buffer.getvalue()).decode("ascii")
        content = f'<img src="data:image/jpeg;base64,{source}" alt="Vùng mặt đã chụp"/>'
    else:
        content = '''<svg class="sample-face" viewBox="0 0 320 400" aria-label="Minh họa khuôn mặt, không phải camera">
        <path d="M91 124 Q92 55 160 54 Q228 55 229 124 L218 233 Q200 287 160 300 Q119 286 102 233Z" fill="#806994" stroke="#cfb6eb" stroke-width="1.5"/>
        <path d="M112 155 Q129 143 145 155 M175 155 Q192 143 208 155 M160 158 L150 204 Q160 211 171 204 M137 238 Q160 250 184 238" fill="none" stroke="#e0caef" stroke-width="2"/>
        <path d="M79 358 Q87 307 125 294 M195 294 Q233 307 241 358" stroke="#b89acb" fill="none"/>
        </svg>'''
    if state not in {'ready', 'running', 'complete'}:
        raise ValueError('Trạng thái ảnh không hợp lệ.')
    beam = '<div class="sweep" aria-hidden="true"></div>' if state == 'running' else ''
    detail = {'ready': 'Kiểm tra vùng mặt trước khi phân tích.',
              'running': 'Đang xử lý ảnh. Đường sáng chỉ biểu thị trạng thái chờ.',
              'complete': 'Xem kết quả phân tích ở bên cạnh.'}[state]
    return f'''<figure class="may-scan {state}"><div class="photo">{content}{beam}</div>
    <figcaption><span class="scan-state" aria-hidden="true"></span><span>{html.escape(status)}<small>{detail}</small></span></figcaption></figure>'''


def workflow_html(stage):
    labels = ['Chụp hoặc tải ảnh', 'Kiểm tra & phân tích', 'Xem kết quả']
    return '<nav class="may-workflow" aria-label="Tiến trình phân tích">' + ''.join(
        f'<span class="{"done" if i < stage else "active" if i == stage else ""}"'
        + (' aria-current="step"' if i == stage else '') + f'>{label}</span>'
        for i, label in enumerate(labels)) + '</nav>'
