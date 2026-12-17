import {useEffect,useState} from 'react';
export async function authRequest(path, body, signal) {
 const response=await fetch(path,{method:body===undefined?'GET':'POST',credentials:'same-origin',signal,
  ...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
 const value=await response.json().catch(()=>({}));
 if(!response.ok){const error=new Error(typeof value.message==='string'?value.message:'Không thể thực hiện yêu cầu.');error.status=response.status;throw error;}
 return value;
}
export function useIdentity(){
 const [user,setUser]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{const c=new AbortController();authRequest('/api/auth/me',undefined,c.signal).then(r=>setUser(r.user))
  .catch(e=>{if(e.name!=='AbortError'&&e.status!==401)setError('Chưa kết nối được tài khoản. Hãy thử tải lại.');})
  .finally(()=>{if(!c.signal.aborted)setLoading(false);});return()=>c.abort();},[]);
 return {user,setUser,loading,error};
}
