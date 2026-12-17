import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
import {LipstickAR} from './lipstick-ar';import './style.css';
const variants=[['do-dat','Đỏ đất'],['hong-dat','Hồng đất'],['cam-dao','Cam đào']].map(([id,color])=>({_id:id,active:true,options:{color},price:0,stock:0}));
const sample={name:'[DEMO] Son màu thử',industry:'beauty',variants};
function TryOn(){const [selected,setSelected]=useState(variants[0]);return <><div className="demo-banner">Phòng thử AR độc lập · Màu demo chưa hiệu chuẩn theo hãng</div><header className="site-header"><div className="header-inner"><a href="/store.html" className="brand">mây<span>.</span></a><a href="/store.html?shop=demo-petal-beauty">Về shop</a></div></header><main style={{paddingTop:28,paddingBottom:40}}><LipstickAR product={sample} demo selectedId={selected._id} onSelect={setSelected} onBack={()=>window.location.assign('/store.html?shop=demo-petal-beauty')}/></main></>;}
createRoot(document.getElementById('root')).render(<TryOn/>);
