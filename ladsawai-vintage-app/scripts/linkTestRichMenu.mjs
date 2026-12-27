/**
 * Creates the 4-button Vendor Rich Menu on LINE Messaging API and links it
 * STRICTLY to LINE_TEST_USER_IDS (per-user only — never affects real customers).
 *
 * Usage: node scripts/linkTestRichMenu.mjs
 */
import fs from 'fs';
import path from 'path';

const envPath = path.resolve(process.cwd(), '.env.local');
const env = Object.fromEntries(
  fs.readFileSync(envPath, 'utf8')
    .split('\n')
    .filter(l => l && !l.trim().startsWith('#') && l.includes('='))
    .map(l => {
      const i = l.indexOf('=');
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')];
    })
);

const token = env.LINE_CHANNEL_ACCESS_TOKEN;
const liffId = env.NEXT_PUBLIC_LINE_LIFF_ID || '2008895416-VNkDCPju';
const testUserIds = (env.LINE_TEST_USER_IDS || '').split(',').map(s => s.trim()).filter(Boolean);

if (!token) throw new Error('Missing LINE_CHANNEL_ACCESS_TOKEN in .env.local');
if (testUserIds.length === 0) throw new Error('Missing LINE_TEST_USER_IDS in .env.local (safety guard)');

const liffUrl = `https://liff.line.me/${liffId}`;
const imgPath = path.resolve(process.cwd(), 'public/line-richmenu-vendor.jpg');
const imgBuffer = fs.readFileSync(imgPath);

const richMenuPayload = {
  size: { width: 2500, height: 1686 },
  selected: true,
  name: 'LVT Vendor Menu (Test Sandbox)',
  chatBarText: 'เมนูร้านค้า',
  areas: [
    {
      bounds: { x: 0, y: 0, width: 1250, height: 843 },
      action: { type: 'message', label: 'เช็คยอด', text: 'เช็คยอด' }
    },
    {
      bounds: { x: 1250, y: 0, width: 1250, height: 843 },
      action: { type: 'uri', label: 'ศูนย์บริการร้านค้า', uri: `${liffUrl}?tab=overview` }
    },
    {
      bounds: { x: 0, y: 843, width: 1250, height: 843 },
      action: { type: 'uri', label: 'แจ้งลาหยุด / ต่อล็อค', uri: `${liffUrl}?tab=monthly` }
    },
    {
      bounds: { x: 1250, y: 843, width: 1250, height: 843 },
      action: { type: 'uri', label: 'ส่งสลิปชำระเงิน', uri: `${liffUrl}?tab=overview` }
    }
  ]
};

async function main() {
  // 1. Delete older test rich menus created by this script to avoid duplicates
  const listRes = await fetch('https://api.line.me/v2/bot/richmenu/list', {
    headers: { Authorization: `Bearer ${token}` }
  });
  const listJson = await listRes.json();
  for (const rm of (listJson.richmenus || [])) {
    if (rm.name === 'LVT Vendor Menu (Test Sandbox)') {
      await fetch(`https://api.line.me/v2/bot/richmenu/${rm.richMenuId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
    }
  }

  // 2. Create Rich Menu object
  const createRes = await fetch('https://api.line.me/v2/bot/richmenu', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(richMenuPayload)
  });
  const createJson = await createRes.json();
  if (!createRes.ok || !createJson.richMenuId) {
    throw new Error(`Create rich menu failed: ${createRes.status} ${JSON.stringify(createJson)}`);
  }
  const richMenuId = createJson.richMenuId;

  // 3. Upload JPEG image
  const uploadRes = await fetch(`https://api-data.line.me/v2/bot/richmenu/${richMenuId}/content`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'image/jpeg'
    },
    body: imgBuffer
  });
  if (!uploadRes.ok) {
    throw new Error(`Upload rich menu image failed: ${uploadRes.status} ${await uploadRes.text()}`);
  }

  // 4. Link STRICTLY to test user IDs only (never sets default for other customers!)
  for (const uid of testUserIds) {
    const linkRes = await fetch(`https://api.line.me/v2/bot/user/${uid}/richmenu/${richMenuId}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!linkRes.ok) {
      throw new Error(`Link rich menu failed for test user: ${linkRes.status} ${await linkRes.text()}`);
    }
  }

  console.log(`RICH_MENU_LINKED_TEST_ONLY: OK (id=${richMenuId}, testUsers=${testUserIds.length})`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
