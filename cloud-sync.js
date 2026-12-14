(function() {
    const CLOUD_URL = 'https://script.google.com/macros/s/AKfycbzVNORFqYrG-Z2GUCIJM3I--X1BtwXuA61e4k9K2qpCOu1RYULq1z8XfGJfTUBOxGly/exec';
    const PASS_STORAGE_KEY = 'wh_cloud_pass_v1';
    const SYNC_KEYS = [
        'wh_portal_projects_v1',
        'wh_portal_1c_reports_v1',
        'wh_portal_passports_v2',
        'wh_portal_kpi_last_session_v2',
        'wh_portal_hidden_cards_v1',
        'wh_portal_hidden_projs_v1',
        'wh_portal_notebook_v1',
        'wh_portal_flowcharts_v1'
    ];

    let CLOUD_PASS = (localStorage.getItem(PASS_STORAGE_KEY) || '').trim();
    let pendingStatus = { text: '🔄 Проверка доступа...', bg: '#eff6ff' };

    // Мгновенно перекрываем экран до подтверждения пароля сервером
    const lockStyle = document.createElement('style');
    lockStyle.id = 'whPortalLockStyle';
    lockStyle.textContent = `
        html.wh-locked body > *:not(#whPortalLockOverlay) { display: none !important; }
        #whPortalLockOverlay {
            position: fixed; inset: 0; z-index: 2147483647;
            background: #0f172a; color: #f8fafc;
            display: flex; align-items: center; justify-content: center;
            font-family: system-ui, -apple-system, sans-serif; padding: 16px;
        }
        .wh-lock-card {
            background: #1e293b; border: 1px solid #334155; border-radius: 14px;
            padding: 24px; width: 100%; max-width: 360px; text-align: center;
            box-shadow: 0 20px 45px rgba(0, 0, 0, 0.45);
        }
        .wh-lock-inp {
            width: 100%; padding: 11px 12px; margin: 14px 0 10px;
            border-radius: 8px; border: 1px solid #475569;
            background: #0f172a; color: #fff; font-size: 15px; text-align: center;
        }
        .wh-lock-btn {
            width: 100%; padding: 11px; border-radius: 8px; border: none;
            background: #2563eb; color: #fff; font-size: 14px; font-weight: 700; cursor: pointer;
        }
        .wh-lock-btn:hover { background: #1d4ed8; }
        .wh-lock-err { color: #f87171; font-size: 12.5px; margin-top: 10px; min-height: 18px; font-weight: 600; }
    `;
    if (!CLOUD_PASS) {
        document.documentElement.classList.add('wh-locked');
    }
    document.head.appendChild(lockStyle);

    function showLockScreen(errMsg) {
        document.documentElement.classList.add('wh-locked');
        if (!document.body) {
            document.addEventListener('DOMContentLoaded', () => showLockScreen(errMsg), { once: true });
            return;
        }
        let ov = document.getElementById('whPortalLockOverlay');
        if (!ov) {
            ov = document.createElement('div');
            ov.id = 'whPortalLockOverlay';
            ov.innerHTML = `
                <div class="wh-lock-card">
                    <div style="font-size:32px; margin-bottom:6px;">🔐</div>
                    <div style="font-size:17px; font-weight:800;">Складской портал</div>
                    <div style="font-size:12.5px; color:#94a3b8; margin-top:4px;">Введите пароль доступа для разблокировки</div>
                    <input type="password" id="whLockPassInput" class="wh-lock-inp" placeholder="Пароль...">
                    <button id="whLockSubmitBtn" class="wh-lock-btn">Войти в портал</button>
                    <div id="whLockErrText" class="wh-lock-err"></div>
                </div>
            `;
            document.body.appendChild(ov);

            const submitPass = () => {
                const val = (document.getElementById('whLockPassInput').value || '').trim();
                if (!val) return;
                CLOUD_PASS = val;
                localStorage.setItem(PASS_STORAGE_KEY, val);
                document.getElementById('whLockErrText').textContent = '⏳ Проверка пароля...';
                pullAllFromCloud();
            };

            document.getElementById('whLockSubmitBtn').onclick = submitPass;
            document.getElementById('whLockPassInput').onkeydown = (e) => {
                if (e.key === 'Enter') submitPass();
            };
        }
        const errEl = document.getElementById('whLockErrText');
        if (errEl) errEl.textContent = errMsg || '';
        const inpEl = document.getElementById('whLockPassInput');
        if (inpEl) inpEl.focus();
    }

    function unlockPortal() {
        document.documentElement.classList.remove('wh-locked');
        const ov = document.getElementById('whPortalLockOverlay');
        if (ov) ov.remove();
        renderBadge();
    }

    function renderBadge() {
        if (!document.body || document.documentElement.classList.contains('wh-locked')) return;
        let badge = document.getElementById('cloudSyncBadge');
        if (!badge) {
            badge = document.createElement('div');
            badge.id = 'cloudSyncBadge';
            badge.title = 'Нажмите, чтобы выйти или сменить пароль';
            badge.style.cssText = 'position:fixed; bottom:14px; right:16px; z-index:99999; padding:6px 13px; border-radius:99px; font-size:12px; font-weight:800; box-shadow:0 3px 10px rgba(0,0,0,0.18); font-family:system-ui,sans-serif; border:1px solid #cbd5e1; cursor:pointer;';
            badge.onclick = function() {
                if (confirm('Заблокировать портал и сбросить сохранённый пароль на этом устройстве?')) {
                    localStorage.removeItem(PASS_STORAGE_KEY);
                    CLOUD_PASS = '';
                    showLockScreen('');
                }
            };
            document.body.appendChild(badge);
        }
        badge.textContent = pendingStatus.text;
        badge.style.background = pendingStatus.bg;
        badge.style.color = '#0f172a';
    }

    function showCloudStatus(text, bg) {
        pendingStatus = { text, bg: bg || '#eff6ff' };
        renderBadge();
    }

    function splitChunks(str, size) {
        const res = [];
        for (let i = 0; i < str.length; i += size) res.push(str.slice(i, i + size));
        return res.length ? res : [''];
    }

    function pushKeyToCloud(key, value) {
        if (!CLOUD_PASS) return;
        showCloudStatus('⏳ Сохранение в облако...', '#fef3c7');
        const chunks = splitChunks(String(value || ''), 42000);
        fetch(CLOUD_URL, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ pass: CLOUD_PASS, key, chunks })
        }).then(() => {
            showCloudStatus('☁️ Облако актуально', '#dcfce7');
        }).catch(() => {
            showCloudStatus('⚠️ Офлайн (локально)', '#fee2e2');
        });
    }

    const origSetItem = localStorage.setItem.bind(localStorage);
    localStorage.setItem = function(key, value) {
        origSetItem(key, value);
        if (SYNC_KEYS.includes(key)) {
            pushKeyToCloud(key, value);
        }
    };

    async function pullAllFromCloud() {
        if (!CLOUD_PASS) {
            showLockScreen('');
            return;
        }
        unlockPortal();
        showCloudStatus('🔄 Проверка доступа...', '#eff6ff');
        try {
            const url = `${CLOUD_URL}?t=${Date.now()}&pass=${encodeURIComponent(CLOUD_PASS)}`;
            const resp = await fetch(url);
            const rawMap = await resp.json();

            if (rawMap && rawMap.__error) {
                localStorage.removeItem(PASS_STORAGE_KEY);
                CLOUD_PASS = '';
                showLockScreen('❌ Неверный пароль. Попробуйте снова.');
                return;
            }

            let changed = false;
            SYNC_KEYS.forEach(key => {
                let assembled = null;
                if (rawMap[key] !== undefined) {
                    assembled = rawMap[key];
                } else if (rawMap[key + '__part_0'] !== undefined) {
                    let idx = 0, buf = '';
                    while (rawMap[key + '__part_' + idx] !== undefined) {
                        buf += rawMap[key + '__part_' + idx];
                        idx++;
                    }
                    assembled = buf;
                }

                const localVal = localStorage.getItem(key);
                if (assembled !== null && assembled !== '') {
                    if (localVal !== assembled) {
                        origSetItem(key, assembled);
                        changed = true;
                    }
                } else if (localVal && localVal !== '[]' && localVal !== '{}') {
                    pushKeyToCloud(key, localVal);
                }
            });

            unlockPortal();
            showCloudStatus('☁️ Облако актуально', '#dcfce7');

            if (changed && !sessionStorage.getItem('cloud_reloaded_once')) {
                sessionStorage.setItem('cloud_reloaded_once', '1');
                location.reload();
            } else {
                sessionStorage.removeItem('cloud_reloaded_once');
            }
        } catch (e) {
            showLockScreen('⚠️ Нет связи с сервером проверки пароля.');
        }
    }

    pullAllFromCloud();
})();
