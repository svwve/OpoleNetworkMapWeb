(function () {
    let overlayEl = null;
    let backdropEl = null;
    let spotlightEl = null;
    let cardEl = null;
    let activeSteps = [];
    let currentIndex = 0;
    let tocOpen = false;
    let isOpen = false;

    function detectPage() {
        const path = window.location.pathname;
        if (path.endsWith('/map.html') || document.getElementById('map')) return 'map';
        if (path.endsWith('/admin.html') || document.getElementById('pending-users')) return 'admin';
        if (path.endsWith('/settings.html') || document.getElementById('change-password-form')) return 'settings';
        return 'projects';
    }

    function isUserAdmin() {
        return localStorage.getItem('role') === 'ADMIN';
    }

    function buildSteps() {
        const admin = isUserAdmin();
        const steps = [
            {
                topicId: 1,
                topicTitle: '1. Nawigacja po mapie i projekty',
                title: 'Przełączanie projektów i górny pasek',
                icon: 'fa-map-location-dot',
                selectors: {
                    map: '.topbar-left',
                    projects: '.projects-grid',
                    settings: '.app-navbar',
                    admin: '.app-navbar'
                },
                text: 'W górnym pasku widzisz nazwę bieżącego projektu oraz skróty do wszystkich sekcji aplikacji.',
                bullets: [
                    'Kliknij „Projekty”, aby wrócić do listy projektów lub otworzyć inną mapę sieciową.',
                    'Na mapie przycisk „Odśwież” pobiera najnowsze urządzenia i światłowody z bazy.',
                    'Przycisk „Poradnik” jest zawsze dostępny w górnym pasku na każdym ekranie.'
                ],
                mapOnly: false
            },
            {
                topicId: 1,
                topicTitle: '1. Nawigacja po mapie i projekty',
                title: 'Panel boczny, warstwy i wyszukiwanie',
                icon: 'fa-layer-group',
                selectors: {
                    map: '#sidebar',
                    projects: '#new-project-btn',
                    settings: '#back-to-map-link',
                    admin: '#back-to-map-link'
                },
                onEnter(page) {
                    if (page === 'map') window.opoleMapTutorialBridge?.openSidebarTab('cameras-tab');
                },
                text: 'Panel boczny grupuje wszystkie elementy projektu w trzech zakładkach: Kamery, Radia i Światłowody.',
                bullets: [
                    'Przycisk z ikoną menu (☰) pozwala zwinąć panel, aby powiększyć obszar roboczy mapy.',
                    'Pole filtrowania szybko zawęża listę, a kliknięcie elementu centruje na nim mapę.',
                    'Ikony oka pozwalają ukryć lub pokazać pojedynczy obiekt albo całą warstwę.'
                ],
                mapOnly: true
            },
            {
                topicId: 2,
                topicTitle: '2. Kamery i radia (edycja, ruch, rozmiar)',
                title: 'Dodawanie i edycja kamer oraz radiów',
                icon: 'fa-camera',
                selectors: {
                    map: admin ? '#btn-add-camera' : '#cameras-list',
                    projects: '#projects-container'
                },
                onEnter(page) {
                    if (page === 'map') window.opoleMapTutorialBridge?.openSidebarTab('cameras-tab');
                },
                text: 'Każdy punkt monitoringu (kamera) i urządzenie radiowe posiada własne dane, opis i znacznik na mapie.',
                bullets: [
                    'Administrator może dodać nowe urządzenie klikając „Dodaj kamerę” (lub w zakładce Radia „Dodaj radio”), a następnie wskazując miejsce na mapie.',
                    'Kliknij istniejący znacznik na mapie lub ikonę edycji na liście, aby otworzyć okno szczegółów.',
                    'Każdy aktywny tryb możesz natychmiast przerwać przyciskiem „Anuluj” na górnym pasku trybu lub klawiszem Esc.'
                ],
                mapOnly: true
            },
            {
                topicId: 2,
                topicTitle: '2. Kamery i radia (edycja, ruch, rozmiar)',
                title: 'Przesuwanie urządzeń i indywidualny rozmiar ikon',
                icon: 'fa-arrows-up-down-left-right',
                selectors: {
                    map: '#map'
                },
                onEnter(page) {
                    if (page === 'map') window.opoleMapTutorialBridge?.openSidebarTab('radios-tab');
                },
                text: 'Każda kamera i każde radio może mieć własny rozmiar ikony oraz zmienianą na żywo lokalizację.',
                bullets: [
                    'W oknie szczegółów urządzenia użyj suwaka „Rozmiar ikony na mapie” (12–64 px) z podglądem na żywo — funkcja dostępna dla operatorów i administratorów.',
                    'Indywidualny rozmiar pozostaje czytelny i proporcjonalny na każdym poziomie przybliżenia, także przy maksymalnym zoomie.',
                    'Administrator może kliknąć „Przesuń na mapie”, przeciągnąć pulsujący znacznik w nowe miejsce i zatwierdzić przyciskiem „Zapisz pozycję” (albo anulować klawiszem Esc).'
                ],
                mapOnly: true
            },
            {
                topicId: 3,
                topicTitle: '3. Galeria wielu zdjęć i Lightbox',
                title: 'Wiele zdjęć urządzenia i powiększanie (Lightbox)',
                icon: 'fa-images',
                selectors: {
                    map: '#cameras-list'
                },
                onEnter(page) {
                    if (page === 'map') window.opoleMapTutorialBridge?.openSidebarTab('cameras-tab');
                },
                text: 'Do każdej kamery i każdego radia możesz przypisać nawet 20 zdjęć (PNG, JPEG lub WebP do 5 MB).',
                bullets: [
                    'W oknie szczegółów kliknij „Dodaj zdjęcia”, aby wybrać jedno lub wiele zdjęć naraz.',
                    'Kliknij miniaturę zdjęcia, aby otworzyć pełnoekranowy podgląd (Lightbox) z nawigacją strzałkami ← / → i zamykaniem klawiszem Esc.',
                    'Administrator może usuwać pojedyncze zdjęcia przyciskiem „×” na miniaturze albo wyczyścić całą galerię przyciskiem „Usuń wszystkie”.'
                ],
                mapOnly: true
            },
            {
                topicId: 4,
                topicTitle: '4. Światłowody (trasy, końce, grubość)',
                title: 'Rysowanie nowej trasy światłowodu',
                icon: 'fa-draw-polygon',
                selectors: {
                    map: admin ? '#btn-add-fiber' : '#fibers-list'
                },
                onEnter(page) {
                    if (page === 'map') window.opoleMapTutorialBridge?.openSidebarTab('fibers-tab');
                },
                text: 'Trasy światłowodowe rysujesz bezpośrednio na mapie z podglądem na żywo, wyborem koloru i grubości.',
                bullets: [
                    'W zakładce Światłowody kliknij „Rysuj nowy światłowód” i klikaj kolejne punkty na mapie (min. 2 punkty).',
                    'Pomyłkowy punkt cofniesz przyciskiem „Cofnij punkt” lub skrótem Ctrl+Z.',
                    'Wpisz nazwę, wybierz kolor oraz grubość linii (1–12 px) i kliknij „Zakończ i zapisz” (lub kliknij dwukrotnie na mapie).'
                ],
                mapOnly: true
            },
            {
                topicId: 4,
                topicTitle: '4. Światłowody (trasy, końce, grubość)',
                title: 'Przedłużanie trasy od kropek na końcach',
                icon: 'fa-code-branch',
                selectors: {
                    map: admin ? '#btn-append-fiber' : '#fibers-list'
                },
                onEnter(page) {
                    if (page === 'map') window.opoleMapTutorialBridge?.openSidebarTab('fibers-tab');
                },
                text: 'Istniejący światłowód możesz płynnie rozbudować z dowolnego jego końca bez rysowania całej trasy od nowa.',
                bullets: [
                    'Kliknij „Przedłuż od końca”, a następnie wskaż wybrany światłowód na mapie lub na liście.',
                    'Na obu końcach trasy pojawią się wyraźne pomarańczowe kropki — kliknij początek lub koniec, od którego chcesz dorysowywać.',
                    'Dodaj nowe punkty na mapie i zatwierdź przyciskiem „Zapisz zmiany” (lub anuluj klawiszem Esc).'
                ],
                mapOnly: true
            },
            {
                topicId: 4,
                topicTitle: '4. Światłowody (trasy, końce, grubość)',
                title: 'Grubość linii, usuwanie wierzchołków i cofanie',
                icon: 'fa-sliders',
                selectors: {
                    map: admin ? '#fiber-tools' : '#fibers-list'
                },
                onEnter(page) {
                    if (page === 'map') window.opoleMapTutorialBridge?.openSidebarTab('fibers-tab');
                },
                text: 'Każdy światłowód ma indywidualną grubość, kolor i pełną obsługę edycji wierzchołków z historią cofania.',
                bullets: [
                    'Kliknij linię światłowodu na mapie, aby szybko zmienić jego indywidualną grubość suwakiem (1–12 px) — zapisuje się od razu i jest czytelna na każdym zoomie.',
                    'Narzędzie „Usuń wierzchołki” wyświetla czerwone punkty załamań — kliknięcie usuwa dany wierzchołek (z zachowaniem minimum 2 punktów).',
                    'Przycisk „Cofnij zmianę trasy” (lub Ctrl+Z) przywraca poprzedni kształt światłowodu po przedłużeniu lub usunięciu wierzchołków.'
                ],
                mapOnly: true
            },
            {
                topicId: 5,
                topicTitle: admin ? '5. Konto (hasło) i panel admina' : '5. Zarządzanie kontem (zmiana hasła)',
                title: 'Zarządzanie kontem i zmiana hasła',
                icon: 'fa-key',
                selectors: {
                    map: '#nav-settings-link',
                    projects: '#nav-settings-link',
                    settings: '#change-password-form',
                    admin: '#nav-settings-link'
                },
                text: 'Każdy zalogowany użytkownik może w dowolnym momencie bezpiecznie zmienić swoje hasło.',
                bullets: [
                    'Wybierz „Zmień hasło” w górnym pasku nawigacji.',
                    'Podaj obecne hasło, wpisz nowe (minimum 8 znaków) i potwierdź je w drugim polu.',
                    'Po zapisaniu możesz wrócić bezpośrednio do listy projektów lub ostatnio otwartej mapy.'
                ],
                mapOnly: false
            }
        ];

        if (admin) {
            steps.push({
                topicId: 5,
                topicTitle: admin ? '5. Konto (hasło) i panel admina' : '5. Zarządzanie kontem (zmiana hasła)',
                title: 'Panel administratora — zatwierdzanie kont i role',
                icon: 'fa-users-gear',
                selectors: {
                    map: '#admin-link',
                    projects: '#admin-link',
                    settings: '#admin-link',
                    admin: '#pending-users'
                },
                text: 'Jako administrator masz dostęp do sekcji „Użytkownicy”, w której zarządzasz dostępem do systemu.',
                bullets: [
                    'Nowo zarejestrowane konta trafiają na listę „Oczekujący na zatwierdzenie” — kliknij „Zatwierdź”, aby je aktywować.',
                    'W sekcji „Aktywni użytkownicy” możesz przełączać rolę konta pomiędzy Operatorem a Administratorem.',
                    'Główne konto „admin” może dodatkowo usuwać konta innych użytkowników.'
                ],
                mapOnly: false
            });
        }

        return steps;
    }

    function getUniqueTopics(steps) {
        const seen = new Map();
        steps.forEach((step, idx) => {
            if (!seen.has(step.topicId)) {
                seen.set(step.topicId, {
                    topicId: step.topicId,
                    topicTitle: step.topicTitle,
                    firstStepIndex: idx
                });
            }
        });
        return Array.from(seen.values());
    }

    function findTargetElement(step, page) {
        const selector = step.selectors?.[page];
        if (!selector) return null;
        const el = document.querySelector(selector);
        if (!el) return null;
        const rect = el.getBoundingClientRect();
        if (rect.width < 4 || rect.height < 4) return null;
        return el;
    }

    function positionCardAndSpotlight() {
        if (!isOpen || !cardEl) return;
        const page = detectPage();
        const step = activeSteps[currentIndex];
        const target = findTargetElement(step, page);

        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const margin = 14;
        const gap = 14;

        cardEl.style.top = '';
        cardEl.style.left = '';
        const cardRect = cardEl.getBoundingClientRect();
        const cardW = Math.min(cardRect.width || 430, vw - margin * 2);
        const cardH = Math.min(cardRect.height || 320, vh - margin * 2);

        if (target) {
            const rect = target.getBoundingClientRect();
            const pad = 6;
            const sTop = Math.max(4, rect.top - pad);
            const sLeft = Math.max(4, rect.left - pad);
            const sWidth = Math.min(vw - sLeft - 4, rect.width + pad * 2);
            const sHeight = Math.min(vh - sTop - 4, rect.height + pad * 2);

            backdropEl.classList.add('hidden');
            spotlightEl.classList.remove('hidden');
            spotlightEl.style.top = `${sTop}px`;
            spotlightEl.style.left = `${sLeft}px`;
            spotlightEl.style.width = `${sWidth}px`;
            spotlightEl.style.height = `${sHeight}px`;

            let left = (vw - cardW) / 2;
            let top = (vh - cardH) / 2;

            if (sLeft + sWidth + gap + cardW <= vw - margin) {
                left = sLeft + sWidth + gap;
                top = Math.max(margin, Math.min(sTop, vh - cardH - margin));
            } else if (sLeft - gap - cardW >= margin) {
                left = sLeft - gap - cardW;
                top = Math.max(margin, Math.min(sTop, vh - cardH - margin));
            } else if (sTop + sHeight + gap + cardH <= vh - margin) {
                top = sTop + sHeight + gap;
                left = Math.max(margin, Math.min(sLeft + (sWidth - cardW) / 2, vw - cardW - margin));
            } else if (sTop - gap - cardH >= margin) {
                top = sTop - gap - cardH;
                left = Math.max(margin, Math.min(sLeft + (sWidth - cardW) / 2, vw - cardW - margin));
            } else {
                left = Math.max(margin, vw - cardW - 22);
                top = Math.max(margin, vh - cardH - 22);
            }

            cardEl.style.left = `${Math.round(left)}px`;
            cardEl.style.top = `${Math.round(top)}px`;
        } else {
            spotlightEl.classList.add('hidden');
            backdropEl.classList.remove('hidden');
            const left = Math.max(margin, Math.round((vw - cardW) / 2));
            const top = Math.max(margin, Math.round((vh - cardH) / 2));
            cardEl.style.left = `${left}px`;
            cardEl.style.top = `${top}px`;
        }
    }

    function renderStep() {
        const page = detectPage();
        const step = activeSteps[currentIndex];
        if (typeof step.onEnter === 'function') {
            step.onEnter(page);
        }

        const total = activeSteps.length;
        const pct = Math.round(((currentIndex + 1) / total) * 100);
        const topics = getUniqueTopics(activeSteps);
        const showMapHint = step.mapOnly && page !== 'map';

        const tocHtml = topics.map(topic => {
            const active = topic.topicId === step.topicId;
            return `<button type="button" class="tutorial-toc-item${active ? ' active' : ''}" data-step-index="${topic.firstStepIndex}">
                <span class="tutorial-toc-num">${topic.topicId}</span>
                <span>${topic.topicTitle.replace(/^\d+\.\s*/, '')}</span>
            </button>`;
        }).join('');

        const bulletsHtml = step.bullets.map(item => `<li>${item}</li>`).join('');

        cardEl.innerHTML = `
            <div class="tutorial-card-header">
                <div class="tutorial-step-meta">
                    <span class="tutorial-step-badge">Krok ${currentIndex + 1} z ${total}</span>
                    <span class="tutorial-topic-tag">${step.topicTitle}</span>
                </div>
                <div class="tutorial-header-controls">
                    <button type="button" id="tutorial-toc-btn" class="tutorial-toc-toggle${tocOpen ? ' active' : ''}" title="Spis tematów">
                        <i class="fa-solid fa-list-ul" aria-hidden="true"></i> Spis
                    </button>
                    <button type="button" id="tutorial-close-x" class="tutorial-close-btn" aria-label="Zamknij poradnik">
                        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
                    </button>
                </div>
            </div>
            <div class="tutorial-progress-track">
                <div class="tutorial-progress-bar" style="width:${pct}%"></div>
            </div>
            <div id="tutorial-toc-panel" class="tutorial-toc${tocOpen ? '' : ' hidden'}">
                ${tocHtml}
            </div>
            <div class="tutorial-card-body">
                <h3><i class="fa-solid ${step.icon}" aria-hidden="true"></i> ${step.title}</h3>
                <p>${step.text}</p>
                <ul class="tutorial-bullets">${bulletsHtml}</ul>
                ${showMapHint ? '<div class="tutorial-context-note"><i class="fa-solid fa-circle-info" aria-hidden="true"></i><span>Ten krok opisuje narzędzia dostępne w widoku mapy — otwórz dowolny projekt, aby wypróbować je na żywo.</span></div>' : ''}
            </div>
            <div class="tutorial-card-footer">
                <button type="button" id="tutorial-skip-btn" class="tutorial-skip-btn">Pomiń / Zamknij</button>
                <div class="tutorial-nav-buttons">
                    <button type="button" id="tutorial-prev-btn" class="btn-secondary btn-sm"${currentIndex === 0 ? ' disabled' : ''}>
                        <i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Wstecz
                    </button>
                    <button type="button" id="tutorial-next-btn" class="btn-primary btn-sm">
                        ${currentIndex === total - 1
                            ? '<i class="fa-solid fa-check" aria-hidden="true"></i> Zakończ'
                            : 'Dalej <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>'}
                    </button>
                </div>
            </div>
        `;

        cardEl.querySelector('#tutorial-close-x').addEventListener('click', closeTutorial);
        cardEl.querySelector('#tutorial-skip-btn').addEventListener('click', closeTutorial);
        cardEl.querySelector('#tutorial-prev-btn').addEventListener('click', () => goToStep(currentIndex - 1));
        cardEl.querySelector('#tutorial-next-btn').addEventListener('click', () => {
            if (currentIndex === activeSteps.length - 1) closeTutorial();
            else goToStep(currentIndex + 1);
        });
        cardEl.querySelector('#tutorial-toc-btn').addEventListener('click', () => {
            tocOpen = !tocOpen;
            renderStep();
        });
        cardEl.querySelectorAll('.tutorial-toc-item').forEach(btn => {
            btn.addEventListener('click', () => {
                const targetIndex = Number(btn.dataset.stepIndex);
                tocOpen = false;
                goToStep(targetIndex);
            });
        });

        requestAnimationFrame(() => {
            positionCardAndSpotlight();
            setTimeout(positionCardAndSpotlight, 270);
        });
    }

    function goToStep(index) {
        if (index < 0 || index >= activeSteps.length) return;
        currentIndex = index;
        renderStep();
    }

    function handleKeydown(event) {
        if (!isOpen) return;
        if (event.key === 'Escape') {
            event.preventDefault();
            closeTutorial();
        } else if (event.key === 'ArrowRight') {
            event.preventDefault();
            if (currentIndex < activeSteps.length - 1) goToStep(currentIndex + 1);
        } else if (event.key === 'ArrowLeft') {
            event.preventDefault();
            if (currentIndex > 0) goToStep(currentIndex - 1);
        }
    }

    function handleViewportChange() {
        if (isOpen) positionCardAndSpotlight();
    }

    function getInitialStepIndex(steps) {
        const page = detectPage();
        if (page === 'settings') {
            const idx = steps.findIndex(s => s.topicId === 5 && s.icon === 'fa-key');
            return idx >= 0 ? idx : 0;
        }
        if (page === 'admin') {
            const idx = steps.findIndex(s => s.icon === 'fa-users-gear');
            return idx >= 0 ? idx : 0;
        }
        return 0;
    }

    function openTutorial(startIndex = null) {
        if (isOpen) {
            closeTutorial();
            return;
        }
        activeSteps = buildSteps();
        currentIndex = typeof startIndex === 'number' && startIndex >= 0 && startIndex < activeSteps.length
            ? startIndex
            : getInitialStepIndex(activeSteps);
        tocOpen = false;
        isOpen = true;

        overlayEl = document.createElement('div');
        overlayEl.id = 'app-tutorial-layer';
        overlayEl.className = 'tutorial-layer';
        overlayEl.addEventListener('click', event => {
            if (event.target === overlayEl) closeTutorial();
        });

        backdropEl = document.createElement('div');
        backdropEl.className = 'tutorial-backdrop hidden';
        backdropEl.addEventListener('click', closeTutorial);

        spotlightEl = document.createElement('div');
        spotlightEl.className = 'tutorial-spotlight hidden';

        cardEl = document.createElement('div');
        cardEl.className = 'tutorial-card';
        cardEl.setAttribute('role', 'dialog');
        cardEl.setAttribute('aria-modal', 'true');
        cardEl.setAttribute('aria-label', 'Interaktywny poradnik aplikacji');

        overlayEl.append(backdropEl, spotlightEl, cardEl);
        document.body.appendChild(overlayEl);

        window.addEventListener('resize', handleViewportChange);
        window.addEventListener('scroll', handleViewportChange, true);
        document.addEventListener('keydown', handleKeydown, true);

        renderStep();
    }

    function closeTutorial() {
        if (!isOpen) return;
        isOpen = false;
        window.removeEventListener('resize', handleViewportChange);
        window.removeEventListener('scroll', handleViewportChange, true);
        document.removeEventListener('keydown', handleKeydown, true);
        if (overlayEl) {
            overlayEl.remove();
            overlayEl = null;
            backdropEl = null;
            spotlightEl = null;
            cardEl = null;
        }
    }

    window.openAppTutorial = openTutorial;
    window.closeAppTutorial = closeTutorial;
    window.isAppTutorialOpen = () => isOpen;

    document.addEventListener('DOMContentLoaded', () => {
        const trigger = document.getElementById('tutorial-btn');
        if (trigger) {
            trigger.addEventListener('click', () => openTutorial());
        }
    });
})();
