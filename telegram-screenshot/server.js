const express = require('express');
const { chromium } = require('playwright');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.static(path.join(__dirname, 'public')));

function parsePostInput(input) {
    let clean = input.trim();
    if (clean.includes('t.me/')) {
        if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
            clean = 'https://' + clean;
        }
        try {
            const url = new URL(clean);
            const pathParts = url.pathname.split('/').filter(p => p);
            if (pathParts.length >= 2) {
                const channel = pathParts[0];
                let messageId = pathParts[1];
                if (messageId.includes('?')) messageId = messageId.split('?')[0];
                return { channel, messageId };
            }
        } catch (e) {
            const parts = clean.split('t.me/')[1].split('/');
            if (parts.length >= 2) {
                let channel = parts[0];
                let messageId = parts[1];
                if (messageId.includes('?')) messageId = messageId.split('?')[0];
                return { channel, messageId };
            }
        }
    } else {
        const parts = clean.split('/');
        if (parts.length >= 2) {
            let channel = parts[0];
            let messageId = parts[1];
            if (messageId.includes('?')) messageId = messageId.split('?')[0];
            return { channel, messageId };
        }
    }
    return null;
}

app.get('/api/screenshot', async (req, res) => {
    try {
        const { 
            post, 
            width = '600', 
            userpic = 'true', 
            color = 'CF5C27',
            padding = '30',
            paddingTop,
            paddingBottom,
            scale = '2'
        } = req.query;

        if (!post) {
            return res.status(400).json({ error: 'Parameter "post" diperlukan' });
        }

        const parsed = parsePostInput(post);
        if (!parsed) {
            return res.status(400).json({ error: 'Format post tidak valid. Gunakan: channel/messageId atau URL t.me' });
        }
        const { channel, messageId } = parsed;

        const widgetUrl = `https://t.me/${channel}/${messageId}?embed=1`;
        console.log(`📥 Membuka: ${widgetUrl}`);

        const browser = await chromium.launch({
            headless: true,
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-gpu',
                '--disable-web-security',
                '--disable-features=VizDisplayCompositor'
            ]
        });

        const viewportWidth = parseInt(width) || 600;
        const viewportHeight = 1200;
        const deviceScale = parseFloat(scale) || 2;

        const context = await browser.newContext({
            viewport: { width: viewportWidth, height: viewportHeight },
            deviceScaleFactor: deviceScale,
            userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            locale: 'en-US',
            timezoneId: 'America/New_York'
        });

        await context.setDefaultNavigationTimeout(30000);
        await context.setDefaultTimeout(30000);

        const page = await context.newPage();

        await page.goto(widgetUrl, {
            waitUntil: 'networkidle',
            timeout: 30000
        });

        console.log('⏳ Menunggu widget termuat...');
        await page.waitForSelector('.tgme_widget_message', { timeout: 15000 });

        // === PADDING INTERNAL CSS (SAMA UNTUK SEMUA SISI) ===
        const pad = parseInt(padding) || 30;
        
        // Parse paddingTop dan paddingBottom jika ada
        let topPad = pad;
        if (paddingTop !== undefined && paddingTop !== null && paddingTop !== '') {
            const parsedTop = parseInt(paddingTop);
            if (!isNaN(parsedTop)) topPad = parsedTop;
        }
        
        let bottomPad = pad;
        if (paddingBottom !== undefined && paddingBottom !== null && paddingBottom !== '') {
            const parsedBottom = parseInt(paddingBottom);
            if (!isNaN(parsedBottom)) bottomPad = parsedBottom;
        }
        
        // Terapkan padding internal ke elemen utama
        // Padding kiri dan kanan = pad, atas = topPad, bawah = bottomPad
        await page.addStyleTag({
            content: `
                .tgme_widget_message {
                    padding: ${topPad}px ${pad}px ${bottomPad}px ${pad}px !important;
                }
            `
        });
        console.log(`✅ Padding internal: top=${topPad}, right=${pad}, bottom=${bottomPad}, left=${pad}`);

        // Ambil elemen (sudah memiliki padding internal)
        const messageElement = await page.$('.tgme_widget_message');
        if (!messageElement) {
            throw new Error('Elemen widget message tidak ditemukan');
        }

        let box = await messageElement.boundingBox();
        if (!box) {
            throw new Error('Gagal mendapatkan bounding box elemen');
        }

        console.log(`📏 Bounding box: x=${box.x}, y=${box.y}, width=${box.width}, height=${box.height}`);

        // Hitung tinggi yang dibutuhkan (dengan sedikit buffer)
        const neededHeight = Math.ceil(box.height + 50);
        if (neededHeight > viewportHeight) {
            console.log(`📐 Memperbesar viewport ke ${neededHeight}px`);
            await page.setViewportSize({ width: viewportWidth, height: neededHeight });
            await page.waitForTimeout(500);
            // Ambil ulang box setelah resize
            box = await messageElement.boundingBox();
            if (!box) {
                throw new Error('Gagal mendapatkan bounding box setelah resize');
            }
            console.log(`📏 Bounding box setelah resize: x=${box.x}, y=${box.y}, width=${box.width}, height=${box.height}`);
        }

        // === CLIP AREA TANPA PADDING TAMBAHAN ===
        // Karena padding sudah ada di dalam elemen, kita potong tepat di bounding box
        const clipArea = {
            x: box.x,
            y: box.y,
            width: box.width,
            height: box.height
        };

        console.log(`✂️  Clip area: x=${clipArea.x}, y=${clipArea.y}, width=${clipArea.width}, height=${clipArea.height}`);

        console.log(`📸 Mengambil screenshot dengan scale=${deviceScale}x...`);
        const screenshot = await page.screenshot({
            type: 'png',
            clip: clipArea,
            omitBackground: false
        });

        await browser.close();

        res.set({
            'Content-Type': 'image/png',
            'Cache-Control': 'public, max-age=3600'
        });
        res.send(screenshot);

        console.log('✅ Screenshot berhasil dikirim');

    } catch (error) {
        console.error('❌ Error:', error.message);
        res.status(500).json({
            error: 'Gagal mengambil screenshot',
            details: error.message
        });
    }
});

app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', message: 'Telegram Screenshot API berjalan' });
});

app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
    console.log(`\n🚀 Server berjalan di http://localhost:${PORT}`);
    console.log(`📱 Cek UI di: http://localhost:${PORT}`);
    console.log(`🔧 Cek API health: http://localhost:${PORT}/api/health`);
    console.log(`📸 Contoh API: http://localhost:${PORT}/api/screenshot?post=infinityhedge/26701&padding=30&scale=2\n`);
});