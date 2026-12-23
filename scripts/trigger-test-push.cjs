const fs = require('fs');
const path = require('path');
const https = require('https');

// Read .env file / process.env to extract Supabase details & admin credentials
const envPath = path.join(__dirname, '../.env');
let supabaseUrl = process.env.VITE_SUPABASE_URL || '';
let supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY || '';
let serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
let pushAdminSecret = process.env.PUSH_ADMIN_SECRET || '';

try {
  if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, 'utf8');
    const lines = envContent.split(/\r?\n/);
    for (const line of lines) {
      const matchUrl = line.match(/^\s*VITE_SUPABASE_URL\s*=\s*(.*?)\s*$/);
      const matchAnon = line.match(/^\s*VITE_SUPABASE_ANON_KEY\s*=\s*(.*?)\s*$/);
      const matchService = line.match(/^\s*SUPABASE_SERVICE_ROLE_KEY\s*=\s*(.*?)\s*$/);
      const matchAdmin = line.match(/^\s*PUSH_ADMIN_SECRET\s*=\s*(.*?)\s*$/);
      if (matchUrl && !supabaseUrl) supabaseUrl = matchUrl[1];
      if (matchAnon && !supabaseAnonKey) supabaseAnonKey = matchAnon[1];
      if (matchService && !serviceRoleKey) serviceRoleKey = matchService[1];
      if (matchAdmin && !pushAdminSecret) pushAdminSecret = matchAdmin[1];
    }
  } else if (!supabaseUrl) {
    console.error('File .env tidak ditemukan di: ' + envPath);
    process.exit(1);
  }
} catch (e) {
  console.error('Gagal membaca file .env:', e.message);
  process.exit(1);
}

supabaseUrl = supabaseUrl.replace(/['"]/g, '').trim();
supabaseAnonKey = supabaseAnonKey.replace(/['"]/g, '').trim();
serviceRoleKey = serviceRoleKey.replace(/['"]/g, '').trim();
pushAdminSecret = pushAdminSecret.replace(/['"]/g, '').trim();

if (!supabaseUrl || (!serviceRoleKey && !pushAdminSecret)) {
  console.error(
    'Error: VITE_SUPABASE_URL serta salah satu dari PUSH_ADMIN_SECRET atau SUPABASE_SERVICE_ROLE_KEY wajib diset.'
  );
  process.exit(1);
}

const payload = JSON.stringify({
  is_test: true,
  title: 'Uji Coba Push Notification 🚀',
  body: 'Pemberitahuan Uji Coba: Sistem push notification Bali PET WebGIS berjalan dengan sukses!'
});

console.log('==================================================');
console.log('Mengirim notifikasi uji coba ke seluruh subscriber...');
console.log('URL Target:', `${supabaseUrl}/functions/v1/test-push-notification`);
console.log('==================================================\n');

try {
  const url = new URL(`${supabaseUrl}/functions/v1/test-push-notification`);
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${serviceRoleKey || supabaseAnonKey}`,
    'Content-Length': Buffer.byteLength(payload)
  };
  if (pushAdminSecret) {
    headers['x-admin-secret'] = pushAdminSecret;
  }

  const options = {
    hostname: url.hostname,
    port: url.port || 443,
    path: url.pathname,
    method: 'POST',
    headers
  };

  const req = https.request(options, (res) => {
    let data = '';
    res.on('data', (chunk) => {
      data += chunk;
    });
    
    res.on('end', () => {
      console.log(`Status Kueri: ${res.statusCode}`);
      try {
        const json = JSON.parse(data);
        console.log('Hasil Respon:\n', JSON.stringify(json, null, 2));
      } catch (e) {
        console.log('Hasil Respon (Raw):\n', data);
      }
    });
  });

  req.on('error', (e) => {
    console.error('Kesalahan Koneksi:', e.message);
  });

  req.write(payload);
  req.end();
} catch (err) {
  console.error('Kesalahan URL Parser:', err.message);
}
