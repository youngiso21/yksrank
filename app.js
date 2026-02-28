/**
 * ==========================================
 * YKS RANKER - İSTEMCİ & VERİTABANI KONTROLÜ
 * ==========================================
 * DİKKAT: Bu uygulama şu an "Local (Yerel)" olarak çalışır.
 * "Gerçek İnsanlarla" tam senkronize (başka PC'lerden veya telefonlardan)
 * oynayabilmek/girilebilmek için Firebase, Supabase veya kendi yazacağın
 * bir Node.js API'a bağlanman gerekir. 
 * Aşağıdaki "Backend_Simülatörü" kısmını kendi veritabanı ayarlarınla 
 * (fetch istekleri) değiştirmen yeterlidir.
 */

const Backend_Simülatörü = {
    // BURAYI "true" YAPIP İÇERİKLERİ DEĞİŞTİRİRSEN GERÇEK VERİTABANINA BAĞLANIR.
    // Ancak Oda sistemi (JSONBlob) ile bu kısmı bypass edeceğiz
    guncelVeritabaninaBaglan: false,

    getTumKullanicilar() {
        let dbString = localStorage.getItem('yks_usersDB');
        let db = dbString ? JSON.parse(dbString) : {};
        let hasChanges = false;
        for (let key in db) {
            if (!db[key].goal && !db[key].inventory) {
                delete db[key];
                hasChanges = true;
            }
        }
        if (hasChanges) {
            localStorage.setItem('yks_usersDB', JSON.stringify(db));
        }
        return db;
    },

    kullaniciKaydet(userObj) {
        let db = this.getTumKullanicilar();
        db[userObj.username] = userObj;
        localStorage.setItem('yks_usersDB', JSON.stringify(db));

        // Eğer odaya bağlıysak değişiklikleri buluta (JSONBlob) gönder!
        syncUserToRoom(userObj);
    },

    sahteVeritabani() {
        return {}; // Orijinal sahte kullanıcılar kaldırıldı, sadece gerçek hesaplar görünecek.
    }
};

// ==========================================
// GLOBAL LİDERLİK TABLOSU (KVDB.io - CORS Uyumlu) SİSTEMİ
// ==========================================
const KVDB_BUCKET_ID = "9DhvsCkrh3RzCajxLD56fC";
const KVDB_API = `https://kvdb.io/${KVDB_BUCKET_ID}/users`;

async function syncUserToRoom(userObj) {
    try {
        // 1. Önce güncel veritabanını çek
        const res = await fetch(KVDB_API, {
            method: 'GET'
        });

        let roomData = {};
        if (res.ok) {
            const text = await res.text();
            roomData = text ? JSON.parse(text) : {};
        }

        // 2. Kendi objemizi güncelle
        roomData[userObj.username] = userObj;

        // 3. Veritabanına geri yaz
        await fetch(KVDB_API, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(roomData)
        });

        // Yenisini yerel bellek olarak ayarla
        localStorage.setItem('yks_usersDB', JSON.stringify(roomData));
        usersDB = roomData;
    } catch (err) {
        console.error("Cloud Sync Error (KVDB)", err);
    }
}

const CHALLENGE_DB = [
    { title: "Odaklanma Ustası", desc: "Bugün planındaki çalışmaya ekstra 2 saat ekle ve sapmadan tamamla.", reward: 150 },
    { title: "Matematik Fatihi", desc: "Sonraki denemende Matematik netini en az 2 net artır.", reward: 200 },
    { title: "Erken Kuş", desc: "Sabah saat 06:00 - 08:00 arası duraksız blok çalışma yap.", reward: 100 },
    { title: "Hataya Tahammül Yok", desc: "En zayıf dersinden sadece yanlışlarına yönelik 50 soru çöz.", reward: 120 },
    { title: "Kafein Sınırı", desc: "Bugün bir şey içerken (kahve vb.) yanında mutlaka 1 test bitir.", reward: 80 }
];

// ==========================================
// UYGULAMA DURUMU (STATE)
// ==========================================
let currentUser = null;
let appExams = [];
let usersDB = Backend_Simülatörü.getTumKullanicilar();
let currentDay = 'Pazartesi';

const RANK_THRESHOLDS = [
    { name: "Bronze", min: 0, icon: "🥉", color: "var(--rank-bronze)" },
    { name: "Silver", min: 800, icon: "🥈", color: "var(--rank-silver)" },
    { name: "Gold", min: 1600, icon: "🥇", color: "var(--rank-gold)" },
    { name: "Platinum", min: 2400, icon: "💠", color: "var(--rank-plat)" },
    { name: "Diamond", min: 3200, icon: "💎", color: "var(--rank-diamond)" },
    { name: "Elite", min: 4000, icon: "👑", color: "var(--rank-elite)" }
];

const EXAM_TEMPLATES = {
    'tyt-standard': [
        { id: 'math', name: 'Matematik', max: 40, weight: 3.3 },
        { id: 'turk', name: 'Türkçe', max: 40, weight: 3.3 },
        { id: 'sci', name: 'Fen Bilimleri', max: 20, weight: 1.5 },
        { id: 'soc', name: 'Sosyal Bilimler', max: 20, weight: 1.5 }
    ],
    'ayt-say': [
        { id: 'math_ayt', name: 'AYT Matematik', max: 40, weight: 4.0 },
        { id: 'phys', name: 'Fizik', max: 14, weight: 3.0 },
        { id: 'chem', name: 'Kimya', max: 13, weight: 3.0 },
        { id: 'bio', name: 'Biyoloji', max: 13, weight: 3.0 }
    ],
    'ayt-ea': [
        { id: 'math_ayt', name: 'AYT Matematik', max: 40, weight: 4.0 },
        { id: 'edeb', name: 'Edebiyat', max: 24, weight: 3.0 },
        { id: 'tarih1', name: 'Tarih-1', max: 10, weight: 2.0 },
        { id: 'cog1', name: 'Coğrafya-1', max: 6, weight: 2.0 }
    ],
    'deneme-sinavi': [
        { id: 'edeb_deneme', name: 'Edebiyat', max: 30, weight: 3.0 },
        { id: 'math_deneme', name: 'Matematik', max: 30, weight: 3.3 },
        { id: 'soc_deneme', name: 'Sosyal', max: 20, weight: 1.5 },
        { id: 'sci_deneme', name: 'Fen', max: 20, weight: 1.5 }
    ]
};

// ==========================================
// BAŞLATICI (INIT)
// ==========================================
document.addEventListener('DOMContentLoaded', async () => {
    // Çapraz cihaz senkronizasyonu için başlangıçta online DB çek (KVDB)
    try {
        const res = await fetch(KVDB_API, { method: 'GET' });
        if (res.ok) {
            const text = await res.text();
            const roomData = text ? JSON.parse(text) : {};
            localStorage.setItem('yks_usersDB', JSON.stringify(roomData));
            usersDB = roomData;
        }
    } catch (err) {
        console.error("Bulut veritabanına bağlanılamadı, yerel veri kullanılıyor", err);
    }

    // Tüm kullanıcı veritabanını yükle
    usersDB = Backend_Simülatörü.getTumKullanicilar();

    // Kullanıcı kontrolü
    const savedUser = localStorage.getItem('yks_currentUser');
    if (savedUser && usersDB && usersDB[savedUser]) {
        currentUser = usersDB[savedUser];

        if (!currentUser.exams) {
            let localExams = JSON.parse(localStorage.getItem(`yks_exams_${savedUser}`));
            currentUser.exams = localExams || [];
        }
        appExams = currentUser.exams;

        // Eğer eskiyse ve schedule objesi yoksa ekle
        if (!currentUser.schedule) currentUser.schedule = {};

        document.getElementById('auth-overlay').classList.remove('active');
        document.getElementById('app-container').classList.remove('hidden');

        const tierData = getRankTier(currentUser.rankPoints || 0);
        currentUser.rankTier = tierData.name;

        updateUI();
        initChart();
    } else {
        localStorage.removeItem('yks_currentUser'); // Temizle
        document.getElementById('auth-overlay').classList.add('active');
        document.getElementById('app-container').classList.add('hidden');
    }

    // Dinleyiciler
    document.getElementById('login-form').addEventListener('submit', handleLogin);
    document.getElementById('register-form').addEventListener('submit', handleRegister);
    document.getElementById('add-exam-form').addEventListener('submit', handleExamSubmission);
    document.getElementById('add-schedule-form').addEventListener('submit', handleScheduleAdd);

    // Otomatik olarak global liderlik tablosunu çek
    refreshLeaderboard(false);
    updateExamDistributions();

    // Periyodik olarak liderlik tablosunu ve bulut verilerini tazele (30 saniyede bir)
    setInterval(() => {
        if (currentUser) {
            refreshLeaderboard(false);
        }
    }, 30000);
});

// ==========================================
// KİMLİK DOĞRULAMA (AUTH)
// ==========================================
async function handleLogin(e) {
    e.preventDefault();
    const user = document.getElementById('login-username').value.trim();
    if (!user) return;

    // Farklı cihazdan girişe olanak tanımak için buluttan çek (KVDB)
    try {
        const res = await fetch(KVDB_API, { method: 'GET' });
        if (res.ok) {
            const text = await res.text();
            const roomData = text ? JSON.parse(text) : {};
            localStorage.setItem('yks_usersDB', JSON.stringify(roomData));
        }
    } catch (err) {
        console.error("Bulut girişi kontrol edilemedi", err);
    }

    // Refresh DB before checking
    usersDB = Backend_Simülatörü.getTumKullanicilar();

    if (usersDB[user]) {
        login(user);
        showToast("Karargaha hoş geldin!", "success");
    } else {
        showToast("Savaşçı bulunamadı! Lütfen kayıt ol.", "error");
    }
}

async function handleRegister(e) {
    e.preventDefault();
    const user = document.getElementById('reg-username').value.trim();
    const goal = document.getElementById('reg-goal').value.trim();
    const area = document.getElementById('reg-area').value;

    if (!user) return;

    // Bulut verisini güncelle ki farklı cihaz kayıtları çakışmasın (KVDB)
    try {
        const res = await fetch(KVDB_API, { method: 'GET' });
        if (res.ok) {
            const text = await res.text();
            const roomData = text ? JSON.parse(text) : {};
            localStorage.setItem('yks_usersDB', JSON.stringify(roomData));
        }
    } catch (err) {
        console.error("Bulut kayıt kontrolü başarısız", err);
    }

    usersDB = Backend_Simülatörü.getTumKullanicilar();

    if (usersDB[user]) {
        showToast("Bu Savaşçı adı zaten savaş alanında!", "error");
        return;
    }

    usersDB[user] = {
        username: user,
        goal: goal,
        area: area,
        rankPoints: 0,
        rankTier: "Unranked",
        totalExams: 0,
        schedule: {},
        exams: [],
        inventory: { packs: 1, activeChallenges: [] }, // Kayıtta hediye 1 paket
        theme: 'dark'
    };
    Backend_Simülatörü.kullaniciKaydet(usersDB[user]); // DB'ye yaz
    login(user);
    showToast("Kayıt başarılı, karargaha hoş geldin!", "success");
}

function login(username) {
    usersDB = Backend_Simülatörü.getTumKullanicilar();
    currentUser = usersDB[username];

    if (!currentUser) { // Fallback error check
        showToast("Kullanıcı yüklenirken hata oluştu!", "error");
        return;
    }

    if (!currentUser.schedule) currentUser.schedule = {};
    if (!currentUser.inventory) currentUser.inventory = { packs: 0, activeChallenges: [] };
    if (!currentUser.theme) currentUser.theme = 'dark';
    if (currentUser.rankPoints === undefined) currentUser.rankPoints = 0;
    if (currentUser.totalExams === undefined) currentUser.totalExams = 0;

    if (!currentUser.exams) {
        let localExams = JSON.parse(localStorage.getItem(`yks_exams_${username}`));
        currentUser.exams = localExams || [];
        Backend_Simülatörü.kullaniciKaydet(currentUser); // Update cloud
    }

    appExams = currentUser.exams;
    localStorage.setItem('yks_currentUser', username);

    document.getElementById('auth-overlay').classList.remove('active');
    document.getElementById('app-container').classList.remove('hidden');

    setTheme(currentUser.theme, false);

    // Ensure tier is correct on load
    const tierData = getRankTier(currentUser.rankPoints);
    currentUser.rankTier = tierData.name;

    updateUI();
    initChart();
}

function logout() {
    currentUser = null;
    appExams = [];
    localStorage.removeItem('yks_currentUser');
    document.getElementById('app-container').classList.add('hidden');
    document.getElementById('auth-overlay').classList.add('active');

    if (progressChart) progressChart.destroy();
}

// ==========================================
// YÖNLENDİRME & GÖRÜNÜM KONTROLÜ
// ==========================================
function navigate(viewId) {
    // Navigasyon linklerini güncelle
    document.querySelectorAll('.nav-links li').forEach(li => li.classList.remove('active'));

    // Eğer event üzerinden çağrıldıysa tıklandığı butonu aktif yap
    if (window.event && window.event.currentTarget && window.event.currentTarget.tagName === 'LI') {
        window.event.currentTarget.classList.add('active');
    } else {
        // Programatik çağrıldıysa ilgili menü öğesini bul ve aktif yap
        const navItems = document.querySelectorAll('.nav-links li');
        navItems.forEach(li => {
            if (li.getAttribute('onclick') && li.getAttribute('onclick').includes(`'${viewId}'`)) {
                li.classList.add('active');
            }
        });
    }

    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    const targetView = document.getElementById(`view-${viewId}`);
    if (targetView) targetView.classList.add('active');

    if (viewId === 'my-exams') renderExamsList();
    if (viewId === 'leaderboard') refreshLeaderboard(false); // Liderlik tablosuna girince buluttan çek
    if (viewId === 'schedule') renderSchedule();
    if (viewId === 'inventory') renderInventory();
}

// Tema Sistemi
function setTheme(themeName, save = true) {
    document.documentElement.setAttribute('data-theme', themeName);

    document.querySelectorAll('.theme-dot').forEach(el => el.classList.remove('active'));
    let colorMap = { 'dark': '#0d1117', 'red': '#5c1a1b', 'light': '#f0f0f0' };

    document.querySelectorAll('.theme-dot').forEach(el => {
        if (el.style.backgroundColor === "" || el.getAttribute("style").includes(colorMap[themeName])) {
            el.classList.add('active'); // fallback selection
        }
    });

    if (save && currentUser) {
        currentUser.theme = themeName;
        saveUserDB();
    }
}

function switchAuth(type) {
    document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.auth-form').forEach(f => f.classList.remove('active'));

    if (type === 'login') {
        document.querySelectorAll('.auth-tab')[0].classList.add('active');
        document.getElementById('login-form').classList.add('active');
    } else {
        document.querySelectorAll('.auth-tab')[1].classList.add('active');
        document.getElementById('register-form').classList.add('active');
    }
}

function saveUserDB() {
    usersDB[currentUser.username] = currentUser;
    Backend_Simülatörü.kullaniciKaydet(currentUser);
}

// ==========================================
// HAFTALIK PROGRAM SİSTEMİ (YENİ)
// ==========================================
function switchDay(day) {
    currentDay = day;
    // Buton görünümlerini güncelle
    document.querySelectorAll('.day-tab').forEach(btn => {
        btn.classList.remove('active');
        let shortName = day.substring(0, 3);
        if (day === 'Perşembe') shortName = 'Per';
        if (day === 'Cumartesi') shortName = 'Cmt';
        if (day === 'Pazar') shortName = 'Paz';

        if (btn.innerText === shortName || btn.innerText === day) {
            btn.classList.add('active');
        }
    });
    renderSchedule();
}

function renderSchedule() {
    const timeline = document.getElementById('schedule-timeline');
    timeline.innerHTML = '';

    if (!currentUser.schedule[currentDay] || currentUser.schedule[currentDay].length === 0) {
        timeline.innerHTML = `<p class="text-center text-secondary">Bu gün için herhangi bir operasyon planı yok.</p>`;
        return;
    }

    // Başlangıç saatine göre sırala
    currentUser.schedule[currentDay].sort((a, b) => a.start.localeCompare(b.start));

    currentUser.schedule[currentDay].forEach((task, index) => {
        let typeText = task.type === 'study' ? 'ÇALIŞMA 📚' : (task.type === 'game' ? 'OYUN 🎮' : 'DİNLENME ☕');

        timeline.innerHTML += `
            <div class="timeline-item type-${task.type}">
                <div class="time-range">${task.start} - ${task.end}</div>
                <div class="event-info">
                    <h4 class="event-title">${task.title}</h4>
                    <span class="event-type">${typeText}</span>
                </div>
                <button class="delete-event" onclick="deleteScheduleTask(${index})" title="Görevi İptal Et">✖</button>
            </div>
        `;
    });
}

function handleScheduleAdd(e) {
    e.preventDefault();
    const start = document.getElementById('sch-start').value;
    const end = document.getElementById('sch-end').value;
    const title = document.getElementById('sch-title').value;
    const type = document.getElementById('sch-type').value;

    if (!currentUser.schedule[currentDay]) currentUser.schedule[currentDay] = [];

    currentUser.schedule[currentDay].push({ start, end, title, type });
    saveUserDB();

    document.getElementById('add-schedule-form').reset();
    renderSchedule();
    showToast("Operasyon plana eklendi!", "success");
}

window.deleteScheduleTask = function (index) {
    currentUser.schedule[currentDay].splice(index, 1);
    saveUserDB();
    renderSchedule();
    showToast("Görev iptal edildi.", "success");
}

// ==========================================
// ENVANTER VE GÖREVLER SİSTEMİ
// ==========================================
function renderInventory() {
    const pContainer = document.getElementById('packs-container');
    const cContainer = document.getElementById('challenges-container');
    document.getElementById('packs-count').innerText = currentUser.inventory.packs;

    // Paketler
    pContainer.innerHTML = '';
    if (currentUser.inventory.packs > 0) {
        for (let i = 0; i < currentUser.inventory.packs; i++) {
            pContainer.innerHTML += `
                <div class="pack-item" onclick="openPack()">
                    <div class="pack-icon">📦</div>
                    <div class="pack-name">Rank Paketi</div>
                    <p style="font-size:0.8rem; color:var(--text-secondary); margin-top:5px;">Açmak için tıkla</p>
                </div>
            `;
        }
    } else {
        pContainer.innerHTML = `<p class="text-secondary w-100 grid-column-span: 100%;">Açılmamış paket bulunmuyor. Yeni paketleri sıralama atlayarak veya deneme girerek kazanabilirsin.</p>`;
    }

    // Görevler
    cContainer.innerHTML = '';
    if (currentUser.inventory.activeChallenges.length > 0) {
        currentUser.inventory.activeChallenges.forEach((chal, idx) => {
            cContainer.innerHTML += `
                <div class="challenge-card">
                    <div class="challenge-header">
                        <div class="challenge-title">${chal.title}</div>
                        <div class="challenge-reward">+${chal.reward} RP</div>
                    </div>
                    <div class="challenge-desc">${chal.desc}</div>
                    <button class="btn-primary w-100" onclick="completeChallenge(${idx})">Görevi Tamamla</button>
                </div>
            `;
        });
    } else {
        cContainer.innerHTML = `<p class="text-secondary">Aktif göreviniz bulunmamaktadır.</p>`;
    }
}

window.openPack = function () {
    if (currentUser.inventory.packs <= 0) return;

    currentUser.inventory.packs -= 1;

    // Rastgele Görev Seç
    const randIdx = Math.floor(Math.random() * CHALLENGE_DB.length);
    const newChal = CHALLENGE_DB[randIdx];

    currentUser.inventory.activeChallenges.push(newChal);
    saveUserDB();
    renderInventory();

    // Görsel Modal Ekle (Ödül ekranı JS ile direkt body'e basılıyor)
    const overlay = document.createElement('div');
    overlay.className = "modal-overlay active";
    overlay.innerHTML = `
        <div class="reward-box glass-panel text-center" style="position:relative;">
            <h2 style="color:var(--accent);">🎁 Paket Açıldı!</h2>
            <div style="font-size: 4rem; margin:1rem 0;">📜</div>
            <h3 style="color:#fff;">Yeni Görev: ${newChal.title}</h3>
            <p style="color:var(--text-secondary); margin-bottom:1rem;">Görev envanterine eklendi. Tamamladığında <strong class="highlight">+${newChal.reward} RP</strong> kazanacaksın.</p>
            <button class="btn-primary" onclick="this.parentElement.parentElement.remove()">Kabul Et</button>
        </div>
    `;
    document.body.appendChild(overlay);
}

window.completeChallenge = function (index) {
    const chal = currentUser.inventory.activeChallenges[index];

    // Ödülü Ver
    currentUser.rankPoints += chal.reward;
    currentUser.inventory.activeChallenges.splice(index, 1);

    const currentTierData = getRankTier(currentUser.rankPoints);
    currentUser.rankTier = currentTierData.name;

    saveUserDB();
    updateUI();
    renderInventory();

    showToast(`Görev tamamlandı! +${chal.reward} Puan eklendi.`, "success");
}

// ==========================================
// DENEME & RANK SİSTEMİ
// ==========================================
function updateExamDistributions() {
    const distType = document.getElementById('exam-dist').value;
    const template = EXAM_TEMPLATES[distType];
    const container = document.getElementById('subjects-container');

    let html = '';
    template.forEach(subj => {
        html += `
        <div class="subject-box">
            <h4>${subj.name} (Max ${subj.max})</h4>
            <div class="box-inputs">
                <input type="number" id="net_${subj.id}" min="-10" max="${subj.max}" step="0.25" placeholder="Net" required>
            </div>
        </div>`;
    });

    container.innerHTML = html;
}

function handleExamSubmission(e) {
    e.preventDefault();
    const name = document.getElementById('exam-name').value;
    const distType = document.getElementById('exam-dist').value;
    const template = EXAM_TEMPLATES[distType];

    let totalScore = 0;
    let totalNet = 0;
    let totalMax = 0;
    let weakest = { name: '', ratio: 100 };
    const nets = {};

    template.forEach(subj => {
        const net = parseFloat(document.getElementById(`net_${subj.id}`).value) || 0;
        nets[subj.name] = net;

        let subjScore = net * subj.weight;
        totalScore += subjScore;
        totalNet += net;
        totalMax += subj.max;

        const ratio = (net / subj.max) * 100;
        if (ratio < weakest.ratio && net < subj.max * 0.5) {
            weakest = { name: subj.name, ratio: ratio };
        }
    });

    let examRawScore = totalScore * 1.5;
    let pointsChange = 0;
    let isRankDrop = false;

    if (appExams.length === 0) {
        pointsChange = examRawScore;
        currentUser.rankPoints = Math.round(pointsChange);
    } else {
        const lastExam = appExams[appExams.length - 1];
        if (examRawScore >= lastExam.rawScore) {
            const diff = examRawScore - lastExam.rawScore;
            pointsChange = Math.min(200 + (diff * 2), 500);
        } else {
            const diff = lastExam.rawScore - examRawScore;
            pointsChange = -Math.min(100 + (diff * 1.5), 300);
            isRankDrop = true;
        }
        currentUser.rankPoints += Math.round(pointsChange);
        if (currentUser.rankPoints < 0) currentUser.rankPoints = 0;
    }

    const previousTier = currentUser.rankTier;
    const currentTierData = getRankTier(currentUser.rankPoints);
    currentUser.rankTier = currentTierData.name;
    currentUser.totalExams += 1;

    appExams.push({
        date: new Date().toISOString(),
        name, type: distType, rawScore: examRawScore, nets, totalNet, totalMax,
        pointsChange: Math.round(pointsChange),
        weakest: weakest.name !== '' ? weakest.name : null
    });

    // 1 Paket Düşürme İhtimali
    if (Math.random() > 0.5) { // %50 şansla paket düşer
        currentUser.inventory.packs += 1;
        setTimeout(() => showToast("Süper! Deneme sonucunda 1 Paket kazandın!", "success"), 1500);
    }

    currentUser.exams = appExams;
    saveUserDB();

    if (previousTier !== currentTierData.name && !isRankDrop && currentTierData.min > 0) {
        showRankUpModal(currentTierData);
        currentUser.inventory.packs += 2; // Rank atlayınca 2 ekstra paket
    } else if (isRankDrop) {
        showToast("Performans düşüşü saptandı, rank puanında azalma oldu.", "error");
    } else {
        showToast("Analiz verileri sisteme işlendi. Puan hesaplandı.", "success");
    }

    document.getElementById('add-exam-form').reset();
    updateExamDistributions();
    updateUI();
    updateChart();
    navigate('dashboard');
}

// ==========================================
// ARAYÜZ, LİDERLİK TABLOSU, ÇİZİMLER
// ==========================================
function getRankTier(points) {
    if (points === undefined || points === null) points = 0;
    let tier = RANK_THRESHOLDS[0]; // Standart olarak en alt seviye Unranked veya Bronze

    // Puan aralıklarını kontrol et
    for (let t of RANK_THRESHOLDS) {
        if (points >= t.min) {
            tier = t;
        }
    }
    return tier;
}

function updateUI() {
    if (!currentUser) return;

    const tierData = getRankTier(currentUser.rankPoints);

    document.getElementById('nav-username').innerText = currentUser.username;
    document.getElementById('nav-rankbadge').innerText = tierData.name;
    document.getElementById('nav-rankbadge').style.color = tierData.color;
    document.getElementById('dash-rank-name').innerText = tierData.name;
    document.getElementById('dash-rank-name').style.color = tierData.color;
    document.getElementById('dash-rank-icon').innerText = tierData.icon;
    document.getElementById('dash-score').innerText = currentUser.rankPoints || 0;
    document.getElementById('dash-total-exams').innerText = currentUser.totalExams || 0;
    document.getElementById('dash-goal').innerText = currentUser.goal || "Atanmadı";

    let nextTierIndex = RANK_THRESHOLDS.findIndex(r => r.name === tierData.name) + 1;
    let maxProgress = 1000;
    let currentInTier = currentUser.rankPoints - tierData.min;

    if (nextTierIndex < RANK_THRESHOLDS.length) {
        maxProgress = RANK_THRESHOLDS[nextTierIndex].min - tierData.min;
    } else {
        currentInTier = maxProgress;
    }

    const pct = Math.min((currentInTier / maxProgress) * 100, 100);
    document.getElementById('top-progress-fill').style.width = pct + '%';
    document.getElementById('top-progress-text').innerText = `${Math.round(currentInTier)}/${maxProgress}`;
}

function renderExamsList() {
    const container = document.getElementById('exams-list');
    const tipsBox = document.getElementById('tactical-tips-box');
    container.innerHTML = '';

    if (appExams.length === 0) {
        container.innerHTML = '<p class="text-center text-secondary">Henüz deneme kaydı yok. Eğitime başla!</p>';
        tipsBox.classList.add('hidden');
        return;
    }

    let globalWeakest = {};

    [...appExams].reverse().forEach((ex, idx) => {
        let diffHTML = ex.pointsChange > 0
            ? `<span class="score-change positive">+${ex.pointsChange} RP</span>`
            : `<span class="score-change negative">${ex.pointsChange} RP</span>`;

        let performanceChange = "0%";
        if (appExams.length > 1 && idx < appExams.length - 1) {
            const curr = appExams[appExams.length - 1 - idx].totalNet;
            const prev = appExams[appExams.length - 1 - idx - 1].totalNet;
            if (prev > 0) {
                const pct = (((curr - prev) / prev) * 100).toFixed(1);
                performanceChange = pct > 0 ? `+${pct}% Artış 📈` : `${pct}% Düşüş 📉`;
            }
        } else if (idx === appExams.length - 1) {
            performanceChange = "Baseline (İlk Giriş)";
        }

        if (ex.weakest) globalWeakest[ex.weakest] = (globalWeakest[ex.weakest] || 0) + 1;

        container.innerHTML += `
            <div class="exam-item">
                <div>
                    <h4 class="highlight">${ex.name}</h4>
                    <p class="subtitle">${new Date(ex.date).toLocaleDateString()} | Net: ${ex.totalNet} / ${ex.totalMax}</p>
                    <p style="font-size:0.8rem; margin-top:5px; color:var(--text-secondary)">Performans: ${performanceChange}</p>
                </div>
                <div class="text-right">${diffHTML}</div>
            </div>`;
    });

    if (Object.keys(globalWeakest).length > 0) {
        tipsBox.classList.remove('hidden');
        const sortedWeakest = Object.keys(globalWeakest).sort((a, b) => globalWeakest[b] - globalWeakest[a]);
        const mainWeak = sortedWeakest[0];

        let adviceHtml = `<p>Son analizlere göre en çok <strong>${mainWeak}</strong> dersinde zorlanıyorsun.</p>`;

        if (mainWeak.includes('Matematik')) {
            adviceHtml += `<ul style="margin-top:10px; margin-left: 20px; font-size: 0.9rem; color: #cbd5e1;">
                <li>Bilimsel Kanıt: Matematik hata analizi olmadan gelişmez.</li>
                <li>Taktik: Yanlış yaptığın konuları "Feynman Tekniği" ile birine anlatıyormuş gibi kağıda yaz.</li>
                <li>Günlük Görev: 30 Dk sadece çözemediğin sorulara tekrar bak.</li></ul>`;
        } else if (mainWeak.includes('Fen')) {
            adviceHtml += `<ul style="margin-top:10px; margin-left: 20px; font-size: 0.9rem; color: #cbd5e1;">
                <li>Bilimsel Kanıt: Derslere formül ezberi olarak değil, doğa kanunu olarak bakmak kalıcılığı artırır.</li>
                <li>Taktik: Akşam uykudan önce 15 dk zihinden fen tekrarı (Aralıklı Tekrar Yöntemi - Spaced Repetition) yap.</li></ul>`;
        } else {
            adviceHtml += `<ul style="margin-top:10px; margin-left: 20px; font-size: 0.9rem; color: #cbd5e1;">
                <li>Bilimsel Kanıt: Sözel ve okuma temelli derslerde "Ebbinghaus Unutma Eğrisi" çok belirgindir.</li>
                <li>Taktik: Pomodoro (25dk çalışma + 5dk mola) yöntemiyle bol soru pratiği yap ve gece yatmadan önce okuma yap.</li></ul>`;
        }
        document.getElementById('tip-content').innerHTML = adviceHtml;
    } else {
        tipsBox.classList.add('hidden');
    }
}

async function refreshLeaderboard(showNotification = true) {
    try {
        const res = await fetch(KVDB_API, { method: 'GET' });
        if (res.ok) {
            const text = await res.text();
            const roomData = text ? JSON.parse(text) : {};
            localStorage.setItem('yks_usersDB', JSON.stringify(roomData));
            usersDB = roomData;
            if (showNotification) showToast("Global liderlik tablosu (KVDB) senkronize edildi!", "success");
        } else {
            if (showNotification) showToast("Bulut tabloya bağlanılamadı.", "warning");
        }
    } catch (err) {
        console.error(err);
        if (showNotification) showToast("Güncelleme başarısız.", "error");
    }
    renderLeaderboard();
}

function renderLeaderboard() {
    usersDB = Backend_Simülatörü.getTumKullanicilar(); // Guncel listeyi çek

    const list = Object.values(usersDB);
    list.sort((a, b) => b.rankPoints - a.rankPoints);

    const tbody = document.getElementById('leaderboard-body');
    tbody.innerHTML = '';

    list.forEach((user, idx) => {
        const tier = getRankTier(user.rankPoints);
        const isMe = currentUser && user.username === currentUser.username;
        tbody.innerHTML += `
            <tr class="${isMe ? 'me' : ''}">
                <td>#${idx + 1}</td>
                <td style="font-weight:600">${user.username} ${isMe ? '(Sen)' : ''}</td>
                <td class="rank-badge-td" style="color: ${tier.color}">${tier.name}</td>
                <td><strong class="highlight">${user.rankPoints}</strong></td>
                <td>${user.totalExams}</td>
            </tr>
        `;
    });
}

// Chart.js
let progressChart = null;
function initChart() {
    const ctx = document.getElementById('progressChart');
    if (!ctx) return;
    Chart.defaults.color = "#8b949e";
    Chart.defaults.font.family = "'Outfit', sans-serif";

    progressChart = new Chart(ctx, {
        type: 'line',
        data: { labels: [], datasets: [{ label: 'Toplam Net', data: [], borderColor: '#58a6ff', backgroundColor: 'rgba(88, 166, 255, 0.1)', borderWidth: 2, pointBackgroundColor: '#58a6ff', tension: 0.4, fill: true }] },
        options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: false, grid: { color: 'rgba(255,255,255,0.05)' } }, x: { grid: { color: 'rgba(255,255,255,0.05)' } } }, plugins: { legend: { display: false } } }
    });
    updateChart();
}

function updateChart() {
    if (!progressChart || appExams.length === 0) return;
    progressChart.data.labels = appExams.map((_, i) => `Deneme ${i + 1}`);
    progressChart.data.datasets[0].data = appExams.map(e => e.totalNet);
    progressChart.update();
}

// PDF Mock
document.getElementById('pdf-input').addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
        document.getElementById('pdf-upload-zone').classList.add('hidden');
        document.getElementById('ai-processing').classList.remove('hidden');

        setTimeout(() => {
            document.getElementById('ai-processing').classList.add('hidden');
            document.getElementById('ai-results').classList.remove('hidden');
            const fileName = e.target.files[0].name;
            document.getElementById('ai-summary-text').innerHTML = `
                Yüklediğin <strong>${fileName}</strong> adlı döküman analiz edildi.<br><br>
                <em>Temel Çıkarımlar:</em> Döküman çoğunlukla formüller ve dönemsel olayların bağlantıları üzerine yoğunlaşıyor. Bilgiler hızlı tekrar için uygundur.
            `;
            document.getElementById('ai-questions-list').innerHTML = `
                <div class="question-item"><p><strong>Soru 1:</strong> Notlarda bahsedilen merkezi konu başlığının diğer alt başlıklara etkisi nedir?</p><button class="btn-secondary" onclick="showToast('Bu özellik test aşamasındadır.', 'warning')">Cevabı Gör</button></div>
            `;
            showToast("AI Analizi Tamamlandı!", "success");
        }, 3000);
    }
});

function showToast(message, type = "success") {
    const container = document.getElementById('toast-container');
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.innerText = message;
    container.appendChild(t);
    setTimeout(() => { t.remove(); }, 3500);
}

function showRankUpModal(tierData) {
    document.getElementById('modal-rank-icon').innerText = tierData.icon;
    document.getElementById('modal-rank-icon').style.color = tierData.color;
    document.getElementById('modal-rank-name').innerText = tierData.name;
    document.getElementById('modal-rank-name').style.color = tierData.color;
    document.getElementById('rank-up-modal').classList.remove('hidden');
}
function closeModal(id) { document.getElementById(id).classList.add('hidden'); }

// ==========================================
// MOBİL GÖRÜNÜM KONTROLÜ
// ==========================================
let storedMobileMode = localStorage.getItem('yks_mobile_mode');
let isMobileMode = false;

if (storedMobileMode !== null) {
    isMobileMode = storedMobileMode === 'true';
} else {
    // Mobil ya da PC olduğunu otomatik algıla
    isMobileMode = window.innerWidth <= 768;
    localStorage.setItem('yks_mobile_mode', isMobileMode);
}

if (isMobileMode) {
    document.body.classList.add('mobile-mode');
    if (document.getElementById('view-toggle-text')) {
        document.getElementById('view-toggle-text').innerText = "PC Görünüm";
        document.getElementById('view-toggle-icon').innerText = "💻";
    }
}

window.toggleViewMode = function () {
    isMobileMode = !isMobileMode;
    localStorage.setItem('yks_mobile_mode', isMobileMode);

    if (isMobileMode) {
        document.body.classList.add('mobile-mode');
        document.getElementById('view-toggle-text').innerText = "PC Görünüm";
        document.getElementById('view-toggle-icon').innerText = "💻";
    } else {
        document.body.classList.remove('mobile-mode');
        document.getElementById('view-toggle-text').innerText = "Mobil Görünüm";
        document.getElementById('view-toggle-icon').innerText = "📱";
    }
};
