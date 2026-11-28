import fs from 'fs';
import path from 'path';

const API_KEY = process.env.NEKOWEB_API_KEY;
const SITE = 'karhukarhu';
const BUILD_DIR = './_site';
const DEPLOY_PATH = '/anight.blog'; // Change to '/anight' if you want the cleaner URL
const API_BASE = `https://nekoweb.org/api/v1/sites/${SITE}/files`;

async function run() {
  // 1. Delete the old folder entirely (This handles your deleted files!)
  console.log('🗑️ Deleting old folder...');
  const deleteRes = await fetch(`${API_BASE}?path=${DEPLOY_PATH}`, {
    method: 'DELETE',
    headers: { 'Authorization': `Bearer ${API_KEY}` }
  });
  if (!deleteRes.ok && deleteRes.status !== 404) {
    console.error('Failed to delete old folder:', await deleteRes.text());
  }

  // 2. Find all files in the _site folder
  const files = getAllFiles(BUILD_DIR);
  console.log(`📦 Found ${files.length} files to upload.`);

  // 3. Upload each file
  for (const file of files) {
    const relativePath = path.relative(BUILD_DIR, file).replace(/\\/g, '/');
    const deployPath = `${DEPLOY_PATH}/${relativePath}`;
    
    // Read file as a Buffer (handles binary images perfectly!)
    const content = fs.readFileSync(file); 

    console.log(`⬆️ Uploading ${deployPath}...`);
    const res = await fetch(`${API_BASE}?path=${deployPath}`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${API_KEY}` },
      body: content
    });
    
    if (!res.ok) {
      console.error(`❌ Failed to upload ${deployPath}:`, await res.text());
    }
  }
  console.log('✅ Deployment complete!');
}

function getAllFiles(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat && stat.isDirectory()) {
      results = results.concat(getAllFiles(filePath));
    } else {
      results.push(filePath);
    }
  });
  return results;
}

run().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
