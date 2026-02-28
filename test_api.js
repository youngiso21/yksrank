const http = require('http');
const https = require('https');

const req = https.request('https://jsonblob.com/api/jsonBlob', {
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
    }
}, (res) => {
    console.log('Status:', res.statusCode);
    console.log('Headers:', res.headers);
});

req.write('{}');
req.end();
