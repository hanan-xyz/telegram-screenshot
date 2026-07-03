// Handle Enter key
document.getElementById('telegram-link').addEventListener('keypress', function(e) {
    if (e.key === 'Enter') {
        generateScreenshot();
    }
});

// ===== DARK MODE TOGGLE =====
function toggleTheme() {
    document.body.classList.toggle('dark-mode');
    const isDark = document.body.classList.contains('dark-mode');
    const icon = document.querySelector('#themeToggle .icon');
    const label = document.getElementById('themeLabel');
    if (isDark) {
        icon.textContent = '☀️';
        label.textContent = 'Light';
        // Simpan preferensi
        localStorage.setItem('theme', 'dark');
    } else {
        icon.textContent = '🌙';
        label.textContent = 'Dark';
        localStorage.setItem('theme', 'light');
    }
}

// Cek preferensi tema saat load
document.addEventListener('DOMContentLoaded', () => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
        document.body.classList.add('dark-mode');
        document.querySelector('#themeToggle .icon').textContent = '☀️';
        document.getElementById('themeLabel').textContent = 'Light';
    }
});

// ===== GENERATE SCREENSHOT =====
async function generateScreenshot() {
    const linkInput = document.getElementById('telegram-link');
    const submitBtn = document.getElementById('submit-btn');
    const btnText = submitBtn.querySelector('.btn-text');
    const btnLoader = submitBtn.querySelector('.btn-loader');
    const resultSection = document.getElementById('result-section');
    const errorSection = document.getElementById('error-section');
    const screenshotImg = document.getElementById('screenshot-img');
    
    // Reset UI
    resultSection.style.display = 'none';
    errorSection.style.display = 'none';
    
    // Validasi input
    let post = linkInput.value.trim();
    if (!post) {
        showError('Masukkan link Telegram terlebih dahulu!');
        return;
    }
    
    // Extract post ID
    post = extractPostId(post);
    if (!post) {
        showError('Format link tidak valid! Gunakan: https://t.me/channel/123 atau channel/123');
        return;
    }
    
    // Tampilkan loading
    submitBtn.disabled = true;
    btnText.textContent = 'Memproses...';
    btnLoader.style.display = 'inline';
    
    // Ambil nilai opsi
    const width = document.getElementById('width').value;
    const color = document.getElementById('color').value.replace('#', '');
    const userpic = document.getElementById('userpic').value;
    const padding = document.getElementById('padding').value || 30;
    const scale = document.getElementById('scale').value || 2;
    const theme = document.getElementById('screenshot-theme').value; // <-- ambil tema
    
    // Buat URL API
    const apiUrl = `/api/screenshot?post=${encodeURIComponent(post)}&width=${width}&color=${color}&userpic=${userpic}&padding=${padding}&scale=${scale}&theme=${theme}`;
    
    try {
        const response = await fetch(apiUrl);
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.error || 'Gagal mengambil screenshot');
        }
        
        const blob = await response.blob();
        const imageUrl = URL.createObjectURL(blob);
        window.lastScreenshotBlob = blob;
        
        screenshotImg.src = imageUrl;
        resultSection.style.display = 'block';
        resultSection.scrollIntoView({ behavior: 'smooth' });
        
    } catch (error) {
        showError(error.message);
    } finally {
        submitBtn.disabled = false;
        btnText.textContent = 'Ambil Screenshot';
        btnLoader.style.display = 'none';
    }
}

function extractPostId(input) {
    if (input.includes('t.me/')) {
        const urlParts = input.split('t.me/')[1].split('/');
        if (urlParts.length >= 2) {
            return `${urlParts[0]}/${urlParts[1]}`;
        }
    } else if (input.includes('/')) {
        return input;
    }
    return null;
}

function showError(message) {
    const errorSection = document.getElementById('error-section');
    const errorMessage = document.getElementById('error-message');
    errorMessage.textContent = message;
    errorSection.style.display = 'block';
    errorSection.scrollIntoView({ behavior: 'smooth' });
}

async function downloadScreenshot() {
    if (!window.lastScreenshotBlob) {
        showError('Tidak ada gambar untuk diunduh');
        return;
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(window.lastScreenshotBlob);
    link.download = `telegram_screenshot_${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

async function copyImage() {
    if (!window.lastScreenshotBlob) {
        showError('Tidak ada gambar untuk disalin');
        return;
    }
    try {
        const item = new ClipboardItem({ 'image/png': window.lastScreenshotBlob });
        await navigator.clipboard.write([item]);
        showNotification('Gambar berhasil disalin ke clipboard! 📋');
    } catch (err) {
        console.error(err);
        showError('Gagal menyalin gambar. Browser mungkin tidak mendukung fitur ini.');
    }
}

async function copyLink() {
    const linkInput = document.getElementById('telegram-link');
    const width = document.getElementById('width').value;
    const color = document.getElementById('color').value.replace('#', '');
    const userpic = document.getElementById('userpic').value;
    const padding = document.getElementById('padding').value || 30;
    const scale = document.getElementById('scale').value || 2;
    const theme = document.getElementById('screenshot-theme').value;
    const post = extractPostId(linkInput.value.trim());
    
    const shareUrl = `${window.location.origin}/api/screenshot?post=${post}&width=${width}&color=${color}&userpic=${userpic}&padding=${padding}&scale=${scale}&theme=${theme}`;
    
    try {
        await navigator.clipboard.writeText(shareUrl);
        showNotification('Link berhasil disalin ke clipboard! 🔗');
    } catch {
        const textArea = document.createElement('textarea');
        textArea.value = shareUrl;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
        showNotification('Link berhasil disalin ke clipboard! 🔗');
    }
}

function showNotification(message) {
    const existing = document.querySelector('.notification');
    if (existing) existing.remove();
    const notif = document.createElement('div');
    notif.className = 'notification';
    notif.innerHTML = `
        <span class="notification-message">${message}</span>
        <button class="notification-close" onclick="this.parentElement.remove()">×</button>
    `;
    document.body.appendChild(notif);
    setTimeout(() => {
        if (notif.parentElement) {
            notif.classList.add('notification-hide');
            setTimeout(() => notif.remove(), 300);
        }
    }, 3000);
}