require('reflect-metadata');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {hashPassword,verifyPassword}=require('../dist/auth/password');
const {credentials,sessionToken,sessionCookie}=require('../dist/auth/auth.service');
const {checkWriteRequest,AuthAttemptGuard}=require('../dist/auth/auth.guard');
test('scrypt salts passwords, accepts correct password and rejects wrong/malformed hash',async()=>{
 const first=await hashPassword('Test-password-123'),second=await hashPassword('Test-password-123');
 assert.notEqual(first,second);assert.equal(await verifyPassword('Test-password-123',first),true);
 assert.equal(await verifyPassword('wrong',first),false);assert.equal(await verifyPassword('anything','invalid'),false);
});
test('registration validates body and cannot self-assign roles',()=>{
 assert.equal(credentials({email:' User@Example.invalid ',password:'longpassword',displayName:' Name '},true).email,'user@example.invalid');
 for(const body of [null,[],{email:{$ne:''},password:'longpassword',displayName:'A'},
 {email:'a@b.c',password:'longpassword',displayName:'A',roles:['admin']},
 {email:'a@b.c',password:'short',displayName:'A'}])assert.throws(()=>credentials(body,true));
});
test('session cookie is HttpOnly, strict, expires and token parser rejects invalid input',()=>{
 const token='a'.repeat(43);assert.equal(sessionToken(`other=x; dacn2_session=${token}`),token);
 assert.equal(sessionToken('dacn2_session=bad'),undefined);
 assert.match(sessionCookie(token),/HttpOnly; SameSite=Strict; Max-Age=28800/);
 assert.match(sessionCookie('',0),/Max-Age=0/);
});
test('write guard blocks cross-site origins and form requests',()=>{
 const req={method:'POST',headers:{'content-type':'application/json',origin:'http://127.0.0.1:5173'}};
 assert.doesNotThrow(()=>checkWriteRequest(req));
 assert.throws(()=>checkWriteRequest({...req,headers:{...req.headers,origin:'https://evil.example'}}),{status:403});
 assert.throws(()=>checkWriteRequest({...req,headers:{...req.headers,'sec-fetch-site':'cross-site'}}),{status:403});
 assert.throws(()=>checkWriteRequest({...req,headers:{'content-type':'application/x-www-form-urlencoded'}}),{status:403});
});
test('login/registration limiter returns 429 after fifteen attempts per IP per minute',()=>{
 const guard=new AuthAttemptGuard();const context={switchToHttp:()=>({getRequest:()=>({method:'POST',ip:'test',headers:{'content-type':'application/json'}})})};
 for(let i=0;i<15;i++)assert.equal(guard.canActivate(context),true);
 assert.throws(()=>guard.canActivate(context),{status:429});
});
