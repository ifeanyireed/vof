const dns = require('dns');
dns.setDefaultResultOrder('ipv4first');
const crypto = require('crypto');
const { neon } = require('../web-app/node_modules/@neondatabase/serverless');

const DATABASE_URL = 'postgresql://neondb_owner:npg_LouPIU72xaSO@ep-broad-moon-b5bq0zrt-pooler.c-7.us-east-2.aws.neon.tech/neondb?channel_binding=require&sslmode=require';
const CLOUDINARY_URL = 'cloudinary://471389829985299:73lW8nFAXx-fD3LU38sQ8GRmksc@kmflnrxu';

const parsed = new URL(CLOUDINARY_URL);
const apiKey = parsed.username;
const apiSecret = parsed.password;
const cloudName = parsed.hostname;

async function uploadDataUrlToCloudinary(dataUrl, folder = 'vof_uploads', baseName = 'file') {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
    return dataUrl;
  }

  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/s);
  if (!match) return dataUrl;

  const mimeType = match[1].trim();
  const buffer = Buffer.from(match[2], 'base64');
  const resourceType = mimeType.startsWith('image/') ? 'image' : 'raw';
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const paramsToSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash('sha1').update(paramsToSign).digest('hex');

  const ext = mimeType === 'application/pdf' ? '.pdf' : (mimeType.split('/')[1] || '.jpg');
  const filename = `${baseName}_${Date.now()}${ext}`;

  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mimeType }), filename);
  form.append('api_key', apiKey);
  form.append('timestamp', timestamp);
  form.append('folder', folder);
  form.append('signature', signature);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`, {
    method: 'POST',
    body: form,
  });

  const json = await res.json();
  if (json.secure_url) {
    console.log(`  Uploaded ${mimeType} (${buffer.length} bytes) -> ${json.secure_url}`);
    return json.secure_url;
  }
  console.error('  Upload failed:', json);
  return dataUrl;
}

async function migrate() {
  const sql = neon(DATABASE_URL);

  console.log('--- Migrating gallery_items ID 19 ---');
  {
    const rows = await sql`SELECT id, title, media_url, photos FROM gallery_items WHERE id = 19;`;
    if (rows.length > 0) {
      const item = rows[0];
      let newMediaUrl = item.media_url;
      if (newMediaUrl && newMediaUrl.startsWith('data:')) {
        console.log(`Uploading media_url for gallery #19...`);
        newMediaUrl = await uploadDataUrlToCloudinary(newMediaUrl, 'vof_gallery', 'gallery_19_cover');
      }
      let photos = typeof item.photos === 'string' ? JSON.parse(item.photos) : item.photos;
      if (Array.isArray(photos)) {
        for (let i = 0; i < photos.length; i++) {
          if (photos[i]?.url && photos[i].url.startsWith('data:')) {
            console.log(`Uploading photo[${i}] for gallery #19...`);
            photos[i].url = await uploadDataUrlToCloudinary(photos[i].url, 'vof_gallery', `gallery_19_p${i}`);
          }
        }
      }
      const photosJson = JSON.stringify(photos);
      await sql`UPDATE gallery_items SET media_url = ${newMediaUrl}, photos = ${photosJson}::jsonb, updated_at = NOW() WHERE id = 19;`;
      console.log('Done gallery #19!');
    }
  }

  console.log('\n--- Migrating gallery_items ID 15 ---');
  {
    const rows = await sql`SELECT id, title, media_url, photos FROM gallery_items WHERE id = 15;`;
    if (rows.length > 0) {
      const item = rows[0];
      let newMediaUrl = item.media_url;
      if (newMediaUrl && newMediaUrl.startsWith('data:')) {
        console.log(`Uploading media_url for gallery #15...`);
        newMediaUrl = await uploadDataUrlToCloudinary(newMediaUrl, 'vof_gallery', 'gallery_15_cover');
      }
      let photos = typeof item.photos === 'string' ? JSON.parse(item.photos) : item.photos;
      if (Array.isArray(photos)) {
        for (let i = 0; i < photos.length; i++) {
          if (photos[i]?.url && photos[i].url.startsWith('data:')) {
            console.log(`Uploading photo[${i}] for gallery #15...`);
            photos[i].url = await uploadDataUrlToCloudinary(photos[i].url, 'vof_gallery', `gallery_15_p${i}`);
          }
        }
      }
      const photosJson = JSON.stringify(photos);
      await sql`UPDATE gallery_items SET media_url = ${newMediaUrl}, photos = ${photosJson}::jsonb, updated_at = NOW() WHERE id = 15;`;
      console.log('Done gallery #15!');
    }
  }

  const outreachIds = [4, 7, 8, 10, 11, 12];
  for (const id of outreachIds) {
    console.log(`\n--- Migrating outreach_reports ID ${id} ---`);
    const rows = await sql`SELECT id, slug, title, documents FROM outreach_reports WHERE id = ${id};`;
    if (rows.length > 0) {
      const item = rows[0];
      let documents = typeof item.documents === 'string' ? JSON.parse(item.documents) : item.documents;
      let changed = false;
      if (Array.isArray(documents)) {
        for (let i = 0; i < documents.length; i++) {
          if (documents[i]?.image && documents[i].image.startsWith('data:')) {
            console.log(`Uploading doc[${i}] (${documents[i].title || 'doc'}) for outreach #${id}...`);
            documents[i].image = await uploadDataUrlToCloudinary(documents[i].image, 'vof_outreach_docs', `outreach_${id}_d${i}`);
            changed = true;
          }
        }
      }
      if (changed) {
        const docsJson = JSON.stringify(documents);
        await sql`UPDATE outreach_reports SET documents = ${docsJson}::jsonb, updated_at = NOW() WHERE id = ${id};`;
        console.log(`Done outreach #${id}!`);
      } else {
        console.log(`Outreach #${id} has no base64 documents.`);
      }
    }
  }

  console.log('\nAll migrations completed successfully!');
}

migrate().catch(console.error);
