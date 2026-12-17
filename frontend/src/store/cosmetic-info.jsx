import React from 'react';
const types={normal:'Da thường',dry:'Da khô',oily:'Da dầu',combination:'Da hỗn hợp'};
const concerns={acne:'Quan tâm mụn',fine_lines:'Nếp nhăn nhỏ',dryness:'Dưỡng ẩm',sun_protection:'Chống nắng',lip_care:'Chăm sóc môi',makeup:'Trang điểm'};
export function CosmeticInfo({details}){
 if(!details)return null;
 const line=(label,text)=><div key={label}><dt>{label}</dt><dd>{text||'Chưa cung cấp'}</dd></div>;
 return <section className="cosmetic-info" aria-label="Thông tin mỹ phẩm"><h4>Thông tin mỹ phẩm</h4>
 <p>{details.sourceType==='demo'?'Dữ liệu giả lập để thử ứng dụng; không phải hướng dẫn sử dụng sản phẩm thật.':details.sourceType==='reference'?'Thông tin tham khảo có nguồn; cần đối chiếu bao bì đúng phiên bản.':'Thông tin do người bán cung cấp; hệ thống chưa kiểm chứng độc lập.'}</p>
 <dl className="attributes">
 {line('Loại da được người bán ghi nhận',details.skinTypes?.map(x=>types[x]||x).join(', '))}
 {line('Nhu cầu',details.concerns?.map(x=>concerns[x]||x).join(', '))}
 {line('Thành phần nổi bật',details.keyIngredients?.join(', '))}
 {line(details.ingredientStatus==='complete'?'Bảng thành phần theo nguồn':'Thành phần đã biên soạn',details.ingredientList)}
 {line('Độ đầy đủ INCI',({complete:'Đầy đủ theo nguồn đã ghi nhận',partial:'Danh sách rút gọn',not_provided:'Chưa biên soạn đầy đủ'})[details.ingredientStatus]||'Chưa xác định')}
 {line('Mô tả công dụng',details.benefits?.join(' '))}
 {line('Cách dùng',details.usageInstructions)}
 {line('Lưu ý sử dụng',details.warnings?.join(' '))}
 {line('Nguồn thông tin',details.sourceLabel)}
 {line('Ngày kiểm tra nguồn',details.sourceCheckedAt)}
 </dl>{/^https?:\/\//i.test(details.sourceUrl||'')&&<a href={details.sourceUrl} target="_blank" rel="noopener noreferrer">Xem nguồn sản phẩm ↗</a>}
 {details.ingredientStatus!=='complete'&&<p>Chưa có bảng thành phần đầy đủ để đối chiếu các thành phần bạn muốn tránh.</p>}</section>;
}
