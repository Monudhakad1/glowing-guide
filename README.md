# AutoDM: personal Instagram comment → DM

Ye tool sirf aapke apne Instagram account ke liye hai. Koi aapki post par keyword comment kare (jaise "LINK"), to use automatically DM mein aapka link chala jata hai. Saath mein comment ke neeche ek public reply bhi ja sakta hai. Sab kuch official Instagram API se hota hai.

## Kya-kya hai
- **Automations**: Post/reel choose karo (ya "All posts", ya "Next post"). Keywords daalo (typo bhi match ho jate hain), phir DM message aur apna link likho. Public reply ki variations bhi daal sakte ho. ON/OFF toggle hai.
- **Follow-gate**: Link sirf followers ko jata hai. Ye aise kaam karta hai:
  1. Comment aate hi DM mein ek button jata hai.
  2. Person button dabata hai (ya koi bhi reply karta hai). Tab Instagram ki User Profile API (`is_user_follow_business`) se check hota hai ki usne aapko follow kiya hai ya nahi.
  3. Follow kiya hai to link bhej diya jata hai. Nahi kiya to "pehle follow karo" message jata hai, saath mein "Followed ✅" button.
- **Tracked link**: DM mein `APP_URL/r/<id>` jata hai. Isse clicks count hote hain, phir person aapke asli link par pahunch jata hai.
- **Activity**: Har comment ka status yahan dikhta hai (sent / skipped / failed / waiting). Contacts ka CSV export bhi hai.
- **Settings**: Instagram token paste karo, webhook ON karo, aur token refresh karo.
- **Safety**:
  - Webhook ka signature check hota hai.
  - Ek comment par sirf ek DM jata hai (dedupe).
  - Apne khud ke comment par DM nahi jata.
  - 7 din se purane comments skip hote hain.
  - Har ghante 700 DM ki cap hai (Meta ki limit 750 hai).
  - Token encrypted rehta hai aur roz auto-refresh hota hai.

## Local par chalana
```bash
cp .env.example .env.local   # values bharo
cp .env.local .env           # drizzle-kit ke liye
docker run -d --name igautodm-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=igautodm -p 5433:5432 postgres:17-alpine
npm install
npm run db:push              # tables banao
npm run dev                  # http://localhost:3000
npm test                     # unit tests
```
Note: Instagram webhooks ko public **https** URL chahiye. Isliye asli test deploy karke hi hoga. Local par test karna ho to Cloudflare Tunnel / ngrok use kar sakte ho.

## Deploy (free): Vercel + Neon
1. **Neon** (neon.tech) par free Postgres banao aur "pooled" connection string copy karo.
2. Code GitHub par push karo, phir **Vercel** par import karo. Saare env vars (`.env.example` dekho) add karo. `APP_URL` mein apna Vercel URL daalo.
3. Apne computer se ek baar tables banao: `.env` mein Neon wala `DATABASE_URL` daal kar `npm run db:push` chalao.
4. `vercel.json` ka cron roz chalega. Ye token refresh karta hai aur waiting comments retry karta hai.

## Meta app setup (ek baar)
1. developers.facebook.com par app banao (type **Business**). Usme **Instagram** product add karo, aur **API setup with Instagram login** choose karo.
2. Aapka IG account **Professional** (Creator/Business) aur **Public** hona chahiye.
3. **Generate access tokens** mein apna account add karo, phir token generate karke app ki **Settings** mein paste karo.
4. **Instagram app secret** copy karke `IG_APP_SECRET` mein daalo.
5. **Configure webhooks** mein ye do values daalo:
   - Callback URL: `APP_URL/api/webhook`
   - Verify token: `WEBHOOK_VERIFY_TOKEN`

   Phir **comments**, **messages** aur **messaging_postbacks** fields ko subscribe karo. Aakhri do follow-gate ke liye zaroori hain.
6. App ki Settings mein **"Turn on webhooks for my account"** dabao.
7. App settings → Basic mein Privacy Policy URL `APP_URL/privacy` daalo. Phir app ko **Live** mode mein daalo.
8. Test karne ke liye kisi **doosre** account se apni post par keyword comment karo, aur Activity page dekho.

Agar comments ke webhooks nahi aa rahe: Meta ke docs ke hisaab se `comments` webhook ke liye app Live hona chahiye, aur Advanced Access bhi lag sakta hai. App Live karo aur Webhooks page par "Test" button se check karo. Phir bhi na aaye to App Review mein `instagram_business_manage_comments` ka Advanced Access maangna padega.

## Env vars
`.env.example` mein har variable ka explanation diya hai.
