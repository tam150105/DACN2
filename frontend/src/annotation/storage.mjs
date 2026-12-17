// IndexedDB holds full review drafts without consuming the small localStorage
// quota. Legacy data is read as fallback and is never deleted or overwritten.
export function createAnnotationStorage(primary,legacy){
 return {
  async read(key){
   let value;
   try{value=await primary.read(key);}catch{/* Try the existing legacy copy. */}
   return value??legacy.getItem(key);
  },
  async write(key,value){
   try{await primary.write(key,value);}
   catch{legacy.setItem(key,value);}
  },
  async backupOnce(key,value){
   if(await this.read(key)!=null)return false;
   await this.write(key,value);return true;
  },
 };
}

let connection;
function database(){
 if(!connection)connection=new Promise((resolve,reject)=>{
  if(typeof indexedDB==='undefined'){reject(Error('IndexedDB không khả dụng'));return;}
  const request=indexedDB.open('may-annotation-storage',1);
  request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('documents'))request.result.createObjectStore('documents');};
  request.onerror=()=>reject(request.error??Error('Không mở được IndexedDB'));
  request.onblocked=()=>reject(Error('IndexedDB đang bị khóa bởi tab cũ'));
  request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>{db.close();connection=undefined;};resolve(db);};
 }).catch(error=>{connection=undefined;throw error;});
 return connection;
}
const primary={
 async read(key){
  const db=await database();
  return new Promise((resolve,reject)=>{
   const transaction=db.transaction('documents','readonly');
   const request=transaction.objectStore('documents').get(key);
   request.onsuccess=()=>resolve(request.result??null);
   request.onerror=()=>reject(request.error);
  });
 },
 async write(key,value){
  const db=await database();
  return new Promise((resolve,reject)=>{
   const transaction=db.transaction('documents','readwrite');
   transaction.objectStore('documents').put(value,key);
   transaction.oncomplete=()=>resolve();
   transaction.onerror=()=>reject(transaction.error);
   transaction.onabort=()=>reject(transaction.error??Error('Không ghi được nhãn'));
  });
 },
};
const legacy={getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value)};
export const annotationStorage=createAnnotationStorage(primary,legacy);
