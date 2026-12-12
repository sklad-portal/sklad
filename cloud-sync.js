(function() {
    const CLOUD_URL = 'https://script.google.com/macros/s/AKfycbzVNORFqYrG-Z2GUCIJM3I--X1BtwXuA61e4k9K2qpCOu1RYULq1z8XfGJfTUBOxGly/exec';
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

    let pendingStatus = { text: '🔄 Подключение к облаку...', bg: '#eff6ff' };

    function renderBadge() {
        if (!document.body) return;
        let badge = document.getElementById('cloudSyncBadge');
        if (!badge) {
            badge = document.createElement('div');
            badge.id = 'cloudSyncBadge';
            badge.style.cssText = 'position:fixed; bottom:14px; right:16px; z-index:99999; padding:6px 13px; border-radius:99px; font-size:12px; font-weight:800; box-shadow:0 3px 10px rgba(0,0,0,0.18); font-family:system-ui,sans-serif; border:1px solid #cbd5e1;';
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

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', renderBadge);
    } else {
        renderBadge();
    }

    function splitChunks(str, size) {
        const res = [];
        for (let i = 0; i < str.length; i += size) res.push(str.slice(i, i + size));
        return res.length ? res : [''];
    }

    function pushKeyToCloud(key, value) {
        showCloudStatus('⏳ Сохранение в облако...', '#fef3c7');
        const chunks = splitChunks(String(value || ''), 42000);
        fetch(CLOUD_URL, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ key, chunks })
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
        showCloudStatus('🔄 Синхронизация...', '#eff6ff');
        try {
            const resp = await fetch(CLOUD_URL + '?t=' + Date.now());
            const rawMap = await resp.json();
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
                    // Если в облаке пусто, а локально уже есть данные — выгружаем их в облако!
                    pushKeyToCloud(key, localVal);
                }
            });

            showCloudStatus('☁️ Облако актуально', '#dcfce7');
            if (changed && !sessionStorage.getItem('cloud_reloaded_once')) {
                sessionStorage.setItem('cloud_reloaded_once', '1');
                location.reload();
            } else {
                sessionStorage.removeItem('cloud_reloaded_once');
            }
        } catch (e) {
            showCloudStatus('⚠️ Локальный режим', '#fee2e2');
        }
    }

    pullAllFromCloud();
})();
