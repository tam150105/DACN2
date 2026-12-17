import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {authRequest,useIdentity} from './auth';
import './style.css';
import './account.css';

function Account(){
 const {user,setUser,loading,error:connectionError}=useIdentity();
 const [mode,setMode]=useState('login'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 async function submit(event){
  event.preventDefault();setBusy(true);setError('');setNotice('');
  const form=new FormData(event.currentTarget);
  const credentials={email:form.get('email'),password:form.get('password')};
  try{
   if(mode==='register')await authRequest('/api/auth/register',{...credentials,displayName:form.get('displayName')});
   const result=await authRequest('/api/auth/login',credentials);setUser(result.user);
  }catch(e){setError(e.message);}finally{setBusy(false);}
 }
 async function logout(){setBusy(true);setError('');try{await authRequest('/api/auth/logout',{});setUser(null);setNotice('Bạn đã đăng xuất.');}catch(e){setError(e.message);}finally{setBusy(false);}}
 async function createShop(event){
  event.preventDefault();setBusy(true);setError('');
  const form=new FormData(event.currentTarget);
  try{await authRequest('/api/seller/shop',{name:form.get('name'),slug:form.get('slug')});setUser((await authRequest('/api/auth/me')).user);setNotice('Shop đã sẵn sàng. Bạn có thể mở kênh người bán.');}
  catch(e){setError(e.message);}finally{setBusy(false);}
 }
 return <><header className="site-header"><div className="header-inner"><a className="brand" href="/store.html">mây<span>.</span></a><a className="seller-entry" href="/store.html">Về cửa hàng</a><a className="seller-entry" href="/seller.html">Kênh người bán</a></div></header>
 <main className="account-layout"><aside className="account-intro"><span className="account-mark">mây.</span><h1>Một nơi cho <br/>những lựa chọn <br/>của bạn.</h1><p>Đăng nhập để bắt đầu trải nghiệm mua sắm hoặc mở không gian cho shop của bạn.</p><p className="account-caption">Thời trang & làm đẹp</p></aside>
 <section className="account-panel" aria-label="Tài khoản">
 {loading?<p role="status">Đang kiểm tra phiên đăng nhập…</p>:connectionError?<p role="alert" className="message error">{connectionError}</p>:user?<>
  <h2>Xin chào, {user.displayName}</h2><p className="account-muted">{user.roles.includes('seller')?'Tài khoản người mua và chủ shop':'Tài khoản người mua'}</p>
  <div className="account-links"><a className="primary" href="/store.html">Khám phá sản phẩm</a>{user.roles.includes('seller')&&<a className="secondary" href="/seller.html">Mở kênh người bán</a>}</div>
  {!user.roles.includes('seller')&&<form className="account-form shop-form" onSubmit={createShop}><h3>Mở shop của bạn</h3><label>Tên shop<input name="name" required maxLength={160} autoComplete="organization"/></label><label>Địa chỉ shop<input name="slug" required maxLength={180} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="shop-cua-ban" aria-describedby="slug-help"/></label><small id="slug-help">Dùng chữ thường không dấu, số và dấu gạch ngang.</small><button className="primary" disabled={busy}>Tạo shop</button></form>}
  <button className="secondary" onClick={logout} disabled={busy}>Đăng xuất</button>
 </>:<><h2>{mode==='login'?'Chào bạn trở lại':'Tạo tài khoản Mây'}</h2><p className="account-muted">{mode==='login'?'Đăng nhập bằng email của bạn.':'Bắt đầu với tài khoản người mua.'}</p>
  <form className="account-form" onSubmit={submit} key={mode}>
   {mode==='register'&&<label>Tên hiển thị<input name="displayName" autoComplete="name" maxLength={120} required/></label>}
   <label>Email<input name="email" type="email" autoComplete="email" maxLength={254} required/></label>
   <label>Mật khẩu<input name="password" type="password" autoComplete={mode==='login'?'current-password':'new-password'} minLength={mode==='register'?10:1} maxLength={128} required aria-describedby={mode==='register'?'password-help':undefined}/></label>
   {mode==='register'&&<small id="password-help">Từ 10 đến 128 ký tự.</small>}
   <button className="primary" disabled={busy}>{busy?'Đang xử lý…':mode==='login'?'Đăng nhập':'Tạo tài khoản'}</button>
  </form><button className="account-switch" disabled={busy} onClick={()=>{setMode(mode==='login'?'register':'login');setError('');setNotice('');}}>{mode==='login'?'Chưa có tài khoản? Đăng ký':'Đã có tài khoản? Đăng nhập'}</button>
 </>}
 {error&&<p role="alert" className="message error">{error}</p>}{notice&&<p role="status" className="account-notice">{notice}</p>}
 </section></main></>;
}
createRoot(document.getElementById('root')).render(<Account/>);
