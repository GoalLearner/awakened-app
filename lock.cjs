// lock <dir-tar> / open: the repository that holds the signing keys is public, so the app travels encrypted
const c=require('crypto'),fs=require('fs');const [,,m,a,b]=process.argv;const pass=(process.env.TOKOMOFU_KEY||'').trim();if(pass.length<40)throw new Error('no key');
if(m==='lock'){const s=c.randomBytes(16),iv=c.randomBytes(12),k=c.scryptSync(pass,s,32),x=c.createCipheriv('aes-256-gcm',k,iv),d=Buffer.concat([x.update(fs.readFileSync(a)),x.final()]);fs.writeFileSync(b,Buffer.concat([s,iv,x.getAuthTag(),d]))}
else{const f=fs.readFileSync(a),k=c.scryptSync(pass,f.subarray(0,16),32),x=c.createDecipheriv('aes-256-gcm',k,f.subarray(16,28));x.setAuthTag(f.subarray(28,44));fs.writeFileSync(b,Buffer.concat([x.update(f.subarray(44)),x.final()]))}
