let _username = '';
let _role = '';
let isAdmin = false;

const projectParams = new URLSearchParams(window.location.search);
const _projectIdRaw = projectParams.get('projectId') ?? projectParams.get('id');
const requestedProjectId = _projectIdRaw === null ? null : Number(_projectIdRaw);
let projectId = null;

document.getElementById('project-name-display').textContent = 'Ładowanie projektu…';

const BASE_STYLE_ZOOM = 13;
const DEFAULT_DEVICE_ICON_SIZE = 26;
const MIN_DEVICE_ICON_SIZE = 12;
const MAX_DEVICE_ICON_SIZE = 64;
const MAX_MAP_ZOOM = 22;
const MAX_DEVICE_PHOTOS = 20;

const canvasRenderer = L.canvas({ padding: 0.5, tolerance: 8 });
const map = L.map('map', {
    preferCanvas: true,
    renderer: canvasRenderer,
    maxZoom: MAX_MAP_ZOOM
}).setView([50.6667, 17.9222], BASE_STYLE_ZOOM);

const fiberEditPane = map.createPane('fiberEditPane');
fiberEditPane.style.zIndex = '650';

L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors',
    maxNativeZoom: 19,
    maxZoom: MAX_MAP_ZOOM
}).addTo(map);

const cameras = {};
const radios = {};
const fibers = {};

let activeMode = null;
let selectFiberIntent = null;
let activeFiberId = null;
let fiberDrawPoints = [];
let fiberDrawLine = null;
let fiberRubberLine = null;
let fiberDrawPointMarkers = [];
let fiberAppendOriginalPointCount = 0;
let fiberAppendFromStart = false;
let fiberAppendEndpointMarkers = [];
let isSavingFiber = false;
let isUpdatingVertex = false;
let isUndoingFiber = false;
let isRefreshingMap = false;
let fiberUndoHistory = [];
const fiberThicknessSeq = {};
let vertexMarkers = [];
let editingFiberId = null;

let cameraDialogMode = 'add';
let dialogDeviceType = 'camera';
let pendingCameraLatLng = null;
let editingDeviceId = null;
let editingDeviceOriginalIconSize = null;
let devicePhotos = [];
let isSavingDevice = false;
let activeDeviceMove = null;
let lastDeviceDragEndAt = 0;

let lightboxIndex = 0;
let photoLightboxReturnFocus = null;

const searchFilters = {
    camera: '',
    radio: '',
    fiber: ''
};

function getDeviceLabels(type) {
    if (type === 'radio') {
        return {
            nom: 'Radio',
            nomLower: 'radio',
            gen: 'radia',
            acc: 'radio',
            added: 'Radio zostało dodane',
            updated: 'Radio zostało zaktualizowane',
            deleted: 'Radio zostało usunięte',
            sizeUpdated: 'Rozmiar ikony radia został zaktualizowany',
            resource: 'radios'
        };
    }
    return {
        nom: 'Kamera',
        nomLower: 'kamera',
        gen: 'kamery',
        acc: 'kamerę',
        added: 'Kamera została dodana',
        updated: 'Kamera została zaktualizowana',
        deleted: 'Kamera została usunięta',
        sizeUpdated: 'Rozmiar ikony kamery został zaktualizowany',
        resource: 'cameras'
    };
}

function setStatus(msg, duration = 3000, variant = 'info') {
    const bar = document.getElementById('status-bar');
    bar.className = `status-bar status-${variant}`;
    bar.textContent = msg;
    bar.classList.remove('hidden');
    clearTimeout(setStatus._timer);
    if (duration > 0) {
        setStatus._timer = setTimeout(() => bar.classList.add('hidden'), duration);
    }
}

function clearStatus() {
    clearTimeout(setStatus._timer);
    document.getElementById('status-bar').classList.add('hidden');
}

function showModeBanner({ icon, title, desc, tone = 'blue', actions = [] }) {
    const banner = document.getElementById('mode-banner');
    const iconWrap = document.getElementById('mode-banner-icon');
    const titleEl = document.getElementById('mode-banner-title');
    const descEl = document.getElementById('mode-banner-desc');
    const actionsEl = document.getElementById('mode-banner-actions');

    banner.className = `mode-banner mode-tone-${tone}`;
    iconWrap.innerHTML = `<i class="fa-solid ${icon}" aria-hidden="true"></i>`;
    titleEl.textContent = title;
    descEl.textContent = desc;
    actionsEl.replaceChildren();

    actions.forEach(action => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `mode-action-btn ${action.variant || 'secondary'}`;
        btn.disabled = Boolean(action.disabled);
        btn.innerHTML = action.icon
            ? `<i class="fa-solid ${action.icon}" aria-hidden="true"></i> ${action.label}`
            : action.label;
        btn.addEventListener('click', action.onClick);
        actionsEl.appendChild(btn);
    });

    banner.classList.remove('hidden');
}

function hideModeBanner() {
    document.getElementById('mode-banner').classList.add('hidden');
    document.getElementById('mode-banner-actions').replaceChildren();
}

async function ensureResponseOk(response, action) {
    if (response.ok) return;
    const body = await response.text();
    let details = body;
    try {
        const errorBody = JSON.parse(body);
        details = errorBody.error || errorBody.message || body;
    } catch {
    }
    throw new Error(`${action}: HTTP ${response.status}${details ? ` — ${details.slice(0, 300)}` : ''}`);
}

function isValidProjectId(id) {
    const value = Number(id);
    return Number.isSafeInteger(value) && value > 0;
}

async function resolveActiveProject() {
    if (isValidProjectId(requestedProjectId)) {
        try {
            const response = await apiFetch(`/api/projects/${requestedProjectId}`);
            if (response.status === 401) {
                throw new Error('Sesja wygasła. Zaloguj się ponownie.');
            }
            if (response.ok) {
                const project = await response.json();
                if (project && isValidProjectId(project.id)) return project;
            }
        } catch (error) {
            if (error.message.includes('Sesja wygasła')) throw error;
            console.warn(`Nie udało się pobrać projektu ${requestedProjectId}; wybieram projekt domyślny.`, error);
        }
    }

    const projectsResponse = await apiFetch('/api/projects');
    await ensureResponseOk(projectsResponse, 'Pobieranie projektów');
    const projects = await projectsResponse.json();
    if (!Array.isArray(projects)) {
        throw new Error('Serwer zwrócił nieprawidłową listę projektów.');
    }

    const firstProject = projects.find(project => project && isValidProjectId(project.id));
    if (firstProject) return firstProject;

    const initializeResponse = await apiFetch('/api/projects/initialize', { method: 'POST' });
    await ensureResponseOk(initializeResponse, 'Inicjalizacja projektu Opole');
    const initializedProject = await initializeResponse.json();
    if (!initializedProject || !isValidProjectId(initializedProject.id)) {
        throw new Error('Serwer nie zwrócił prawidłowego ID projektu Opole.');
    }
    return initializedProject;
}

function parseCoordinate(value) {
    if (typeof value !== 'number' && !(typeof value === 'string' && value.trim() !== '')) return null;
    const coordinate = Number(value);
    return Number.isFinite(coordinate) ? coordinate : null;
}

function getCameraCoordinates(data) {
    if (!data) return null;
    const lat = parseCoordinate(data.lat ?? data.latitude);
    const lng = parseCoordinate(data.lng ?? data.longitude);
    if (lat === null || lng === null || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
    return { lat, lng };
}

function setCursor(type) {
    document.body.classList.remove('map-cursor-crosshair', 'map-cursor-cell', 'map-cursor-move');
    if (type) document.body.classList.add(`map-cursor-${type}`);
}

function clearFiberDrawArtifacts() {
    if (fiberDrawLine) {
        map.removeLayer(fiberDrawLine);
        fiberDrawLine = null;
    }
    if (fiberRubberLine) {
        map.removeLayer(fiberRubberLine);
        fiberRubberLine = null;
    }
    fiberDrawPointMarkers.forEach(marker => map.removeLayer(marker));
    fiberDrawPointMarkers = [];
}

function exitMode(showCancelNotice = false) {
    if (activeDeviceMove?.saving || isSavingFiber) return;
    if (activeDeviceMove) cancelDeviceMove(false, true);
    const hadMode = activeMode !== null;

    activeMode = null;
    selectFiberIntent = null;
    activeFiberId = null;
    fiberDrawPoints = [];
    fiberAppendOriginalPointCount = 0;
    fiberAppendFromStart = false;
    isSavingFiber = false;

    clearFiberDrawArtifacts();
    clearFiberAppendEndpointMarkers();
    clearVertexMarkers();
    map.doubleClickZoom.enable();
    setCursor(null);
    hideModeBanner();
    document.querySelectorAll('.tool-btn').forEach(btn => btn.classList.remove('active'));
    updateFiberDrawingControls();
    updateFiberToolStates();

    if (showCancelNotice && hadMode) {
        setStatus('Anulowano aktywny tryb', 2000, 'info');
    }
}

function updateActiveModeBanner() {
    if (activeMode === 'add-camera') {
        showModeBanner({
            icon: 'fa-camera',
            title: 'Dodawanie kamery',
            desc: 'Kliknij w wybrane miejsce na mapie, aby ustawić kamerę.',
            tone: 'blue'
        });
    } else if (activeMode === 'add-radio') {
        showModeBanner({
            icon: 'fa-tower-broadcast',
            title: 'Dodawanie radia',
            desc: 'Kliknij w wybrane miejsce na mapie, aby ustawić urządzenie radiowe.',
            tone: 'violet'
        });
    } else if (activeMode === 'move-device' && activeDeviceMove) {
        const position = activeDeviceMove.marker.getLatLng();
        showModeBanner({
            icon: 'fa-arrows-up-down-left-right',
            title: `Przesuwanie: ${activeDeviceMove.label}`,
            desc: activeDeviceMove.saving
                ? 'Zapisywanie nowej pozycji…'
                : `Przeciągnij znacznik na mapie (${position.lat.toFixed(6)}, ${position.lng.toFixed(6)}).`,
            tone: 'amber',
            actions: [
                {
                    label: activeDeviceMove.saving ? 'Zapisywanie…' : 'Zapisz pozycję',
                    icon: 'fa-check',
                    variant: 'primary',
                    disabled: activeDeviceMove.saving,
                    onClick: saveDevicePosition
                }
            ]
        });
    } else if (activeMode === 'draw-fiber') {
        showModeBanner({
            icon: 'fa-draw-polygon',
            title: 'Rysowanie światłowodu',
            desc: `Klikaj na mapie, aby wyznaczyć trasę (punkty: ${fiberDrawPoints.length}, min. 2).`,
            tone: 'blue',
            actions: [
                {
                    label: 'Cofnij punkt',
                    icon: 'fa-rotate-left',
                    variant: 'secondary',
                    disabled: fiberDrawPoints.length === 0 || isSavingFiber,
                    onClick: undoLastDrawPoint
                },
                {
                    label: 'Zakończ',
                    icon: 'fa-check',
                    variant: 'success',
                    disabled: fiberDrawPoints.length < 2 || isSavingFiber,
                    onClick: finishFiberDrawing
                }
            ]
        });
    } else if (activeMode === 'select-fiber') {
        const intentMap = {
            append: ['Wybór światłowodu do przedłużenia', 'Kliknij linię światłowodu na mapie lub wybierz go z listy po lewej.'],
            'vertex-delete': ['Wybór światłowodu do usunięcia wierzchołków', 'Kliknij linię światłowodu na mapie lub pozycję z listy.'],
            edit: ['Wybór światłowodu do edycji', 'Kliknij linię światłowodu na mapie lub wybierz go z listy.']
        };
        const [title, desc] = intentMap[selectFiberIntent] || ['Wybór światłowodu', 'Kliknij światłowód na mapie lub na liście.'];
        showModeBanner({
            icon: 'fa-hand-pointer',
            title,
            desc,
            tone: 'amber'
        });
    } else if (activeMode === 'select-fiber-end') {
        const name = fibers[activeFiberId]?.data?.name || 'światłowód';
        showModeBanner({
            icon: 'fa-code-branch',
            title: `Wybór końca trasy: ${name}`,
            desc: 'Kliknij pomarańczową kropkę na początku lub końcu światłowodu, od którego chcesz dorysować trasę.',
            tone: 'amber'
        });
    } else if (activeMode === 'append-fiber') {
        const name = fibers[activeFiberId]?.data?.name || 'światłowód';
        const added = Math.max(0, fiberDrawPoints.length - fiberAppendOriginalPointCount);
        showModeBanner({
            icon: 'fa-code-branch',
            title: `Przedłużanie: ${name}`,
            desc: `Klikaj na mapie od ${fiberAppendFromStart ? 'początku' : 'końca'} trasy (dodane punkty: ${added}).`,
            tone: 'blue',
            actions: [
                {
                    label: 'Cofnij punkt',
                    icon: 'fa-rotate-left',
                    variant: 'secondary',
                    disabled: added < 1 || isSavingFiber,
                    onClick: undoLastDrawPoint
                },
                {
                    label: 'Zapisz zmiany',
                    icon: 'fa-check',
                    variant: 'success',
                    disabled: added < 1 || isSavingFiber,
                    onClick: finishAppendFiber
                }
            ]
        });
    } else if (activeMode === 'vertex-delete') {
        const fb = fibers[activeFiberId];
        const name = fb?.data?.name || 'światłowód';
        const pointCount = fb ? parsePoints(fb.data.pathJson).length : 0;
        const canUndo = fiberUndoHistory.some(item => item.fiberId === activeFiberId);
        showModeBanner({
            icon: 'fa-circle-minus',
            title: `Usuwanie wierzchołków: ${name}`,
            desc: `Klikaj czerwone punkty, aby je usunąć (pozostało punktów: ${pointCount}, min. 2).`,
            tone: 'danger',
            actions: canUndo
                ? [{
                    label: 'Cofnij',
                    icon: 'fa-rotate-left',
                    variant: 'secondary',
                    disabled: isUndoingFiber,
                    onClick: () => undoLastFiberChange(activeFiberId)
                }]
                : []
        });
    } else {
        hideModeBanner();
    }
}

function updateFiberDrawingControls() {
    const controls = document.getElementById('fiber-draw-controls');
    const nameLabel = document.getElementById('fiber-draw-name-label');
    const styleRow = document.getElementById('fiber-draw-style-row');
    const instructions = document.getElementById('fiber-draw-instructions');
    const pointCount = document.getElementById('fiber-draw-point-count');
    const finishButton = document.getElementById('btn-finish-fiber-drawing');
    const undoPointButton = document.getElementById('btn-undo-draw-point');
    const isDrawingNew = activeMode === 'draw-fiber';
    const isAppending = activeMode === 'append-fiber';
    const isDrawing = isDrawingNew || isAppending;

    controls.classList.toggle('hidden', !isDrawing);
    nameLabel.classList.toggle('hidden', !isDrawingNew);
    styleRow.classList.toggle('hidden', !isDrawingNew);
    if (!isDrawing) return;

    instructions.textContent = isDrawingNew
        ? 'Klikaj na mapie, aby dodawać punkty trasy. Wymagane są co najmniej 2 punkty.'
        : `Klikaj na mapie, aby przedłużyć trasę od wybranego ${fiberAppendFromStart ? 'początku' : 'końca'}.`;
    const addedPoints = isAppending
        ? Math.max(0, fiberDrawPoints.length - fiberAppendOriginalPointCount)
        : fiberDrawPoints.length;
    pointCount.textContent = isAppending
        ? `Dodane punkty: ${addedPoints}`
        : `Punkty trasy: ${fiberDrawPoints.length}`;
    undoPointButton.disabled = isSavingFiber || (isAppending ? addedPoints < 1 : fiberDrawPoints.length < 1);
    finishButton.innerHTML = isDrawingNew
        ? '<i class="fa-solid fa-check" aria-hidden="true"></i> Zakończ i zapisz'
        : '<i class="fa-solid fa-check" aria-hidden="true"></i> Zapisz zmiany';
    finishButton.disabled = isDrawingNew
        ? fiberDrawPoints.length < 2 || isSavingFiber
        : addedPoints < 1 || isSavingFiber;

    updateActiveModeBanner();
}

function pushUndo(fiberId, points) {
    fiberUndoHistory.push({
        fiberId,
        points: points.map(point => [...point])
    });
    if (fiberUndoHistory.length > 50) {
        fiberUndoHistory.shift();
    }
    updateFiberToolStates();
}

function buildDevicePayload(data) {
    const photos = getDevicePhotos(data);
    return {
        projectId: Number(projectId),
        name: (data.name || '').trim(),
        description: data.description || null,
        photos,
        lat: Number(data.lat),
        lng: Number(data.lng),
        isVisible: data.isVisible !== false,
        iconSize: normalizeDeviceIconSize(data.iconSize)
    };
}

function buildFiberPayload(data) {
    return {
        projectId: Number(projectId),
        name: (data.name || '').trim(),
        pathJson: data.pathJson,
        color: /^#[0-9a-fA-F]{6}$/.test(data.color) ? data.color : '#2563eb',
        thickness: normalizeFiberThickness(data.thickness),
        isVisible: data.isVisible !== false
    };
}

async function fetchProjectCollections() {
    const collections = [
        { type: 'camera', url: `/api/map/cameras?projectId=${projectId}`, label: 'kamery' },
        { type: 'radio', url: `/api/map/radios?projectId=${projectId}`, label: 'radia' },
        { type: 'fiber', url: `/api/map/fibers?projectId=${projectId}`, label: 'światłowody' }
    ];
    return Promise.all(collections.map(async collection => {
        try {
            const response = await apiFetch(collection.url);
            await ensureResponseOk(response, `Pobieranie ${collection.label}`);
            const data = await response.json();
            if (!Array.isArray(data)) {
                throw new Error(`Serwer zwrócił nieprawidłową listę: ${collection.label}`);
            }
            return { ...collection, data, error: null };
        } catch (error) {
            console.error(`Nie udało się pobrać ${collection.label}:`, error);
            return { ...collection, data: null, error };
        }
    }));
}

function reconcileDevices(type, incoming) {
    const collection = type === 'radio' ? radios : cameras;
    const seenIds = new Set();
    let count = 0;

    incoming.forEach(item => {
        if (!item || item.id === null || item.id === undefined) return;
        const idKey = String(item.id);
        seenIds.add(idKey);
        const existing = collection[item.id];
        if (existing) {
            const coordinates = getCameraCoordinates(item);
            if (!coordinates) return;
            item.lat = coordinates.lat;
            item.lng = coordinates.lng;
            item.iconSize = normalizeDeviceIconSize(item.iconSize);
            existing.data = item;
            existing.visible = item.isVisible !== false;
            existing.marker.setLatLng([coordinates.lat, coordinates.lng]);
            existing.marker.setIcon(createDeviceIcon(type, existing.visible, item.iconSize));
            existing.renderedIconSize = getDeviceIconSize(item.iconSize);
            count++;
        } else if (addDeviceToMap(type, item, false)) {
            count++;
        }
    });

    Object.keys(collection).forEach(id => {
        if (!seenIds.has(String(id))) {
            map.removeLayer(collection[id].marker);
            delete collection[id];
        }
    });

    return count;
}

function reconcileFibers(incoming) {
    const seenIds = new Set();
    let count = 0;

    incoming.forEach(item => {
        if (!item || item.id === null || item.id === undefined) return;
        const points = parsePoints(item.pathJson);
        if (points.length < 2) return;
        const idKey = String(item.id);
        seenIds.add(idKey);
        item.pathJson = JSON.stringify(points);
        item.color = /^#[0-9a-fA-F]{6}$/.test(item.color) ? item.color : '#2563eb';
        item.thickness = normalizeFiberThickness(item.thickness);

        const existing = fibers[item.id];
        if (existing) {
            existing.data = item;
            existing.visible = item.isVisible !== false;
            refreshFiberPolyline(item.id, true);
            count++;
        } else if (addFiberToMap(item, false)) {
            count++;
        }
    });

    Object.keys(fibers).forEach(id => {
        if (!seenIds.has(String(id))) {
            if (fibers[id].polyline) map.removeLayer(fibers[id].polyline);
            delete fibers[id];
            fiberUndoHistory = fiberUndoHistory.filter(entry => String(entry.fiberId) !== String(id));
        }
    });

    return count;
}

async function reloadMapData(isManualRefresh = false) {
    if (isRefreshingMap || !isValidProjectId(projectId)) return;
    isRefreshingMap = true;
    const refreshBtn = document.getElementById('refresh-btn');
    const refreshIcon = refreshBtn?.querySelector('i');
    if (refreshBtn) refreshBtn.disabled = true;
    if (refreshIcon) refreshIcon.classList.add('fa-spin');

    try {
        const results = await fetchProjectCollections();
        let cameraCount = Object.keys(cameras).length;
        let radioCount = Object.keys(radios).length;
        let fiberCount = Object.keys(fibers).length;

        results.forEach(({ type, data }) => {
            if (!data) return;
            if (type === 'camera') cameraCount = reconcileDevices('camera', data);
            else if (type === 'radio') radioCount = reconcileDevices('radio', data);
            else fiberCount = reconcileFibers(data);
        });

        renderCamerasList();
        renderRadiosList();
        renderFibersList();
        updateFiberToolStates();
        map.invalidateSize();

        const failed = results.filter(r => r.error).map(r => r.label);
        if (failed.length) {
            setStatus(`Nie udało się pobrać: ${failed.join(', ')}.`, 6000, 'error');
        } else {
            const prefix = isManualRefresh ? 'Odświeżono mapę' : 'Załadowano';
            setStatus(`${prefix}: ${cameraCount} kamer, ${radioCount} radiów, ${fiberCount} światłowodów`, 3000, 'success');
        }
    } finally {
        isRefreshingMap = false;
        if (refreshBtn) refreshBtn.disabled = false;
        if (refreshIcon) refreshIcon.classList.remove('fa-spin');
    }
}

async function loadProjectDataFromDatabase() {
    try {
        const sessionResponse = await apiFetch('/api/auth/session');
        if (!sessionResponse.ok) throw new Error(`HTTP ${sessionResponse.status}`);
        const session = await sessionResponse.json();
        if (!session.success) {
            localStorage.removeItem('username');
            localStorage.removeItem('role');
            window.location.replace('index.html');
            return;
        }
        _username = session.username;
        _role = session.role;
        isAdmin = _role === 'ADMIN';
        localStorage.setItem('username', _username);
        localStorage.setItem('role', _role);
        document.getElementById('user-chip').innerHTML =
            `<i class="fa-solid fa-user-shield" aria-hidden="true"></i> ${escapeHtml(_username)} <span class="chip-role">${isAdmin ? 'Admin' : 'Operator'}</span>`;
        document.querySelectorAll('.admin-only').forEach(element => {
            element.classList.toggle('hidden', !isAdmin);
        });
    } catch (error) {
        console.error('Nie udało się zweryfikować sesji:', error);
        setStatus('Sesja wygasła. Zaloguj się ponownie.', 4000, 'error');
        localStorage.removeItem('username');
        localStorage.removeItem('role');
        window.location.replace('index.html');
        return;
    }

    try {
        const project = await resolveActiveProject();
        projectId = Number(project.id);
        sessionStorage.setItem('lastProjectId', String(projectId));
        document.getElementById('project-name-display').textContent = project.name || `Projekt #${projectId}`;
        const currentUrl = new URL(window.location.href);
        currentUrl.searchParams.delete('id');
        currentUrl.searchParams.set('projectId', String(projectId));
        window.history.replaceState(null, '', currentUrl);
    } catch (error) {
        console.error('Nie udało się ustalić aktywnego projektu:', error);
        setStatus(`Nie udało się załadować projektu: ${error.message}`, 8000, 'error');
        return;
    }

    await reloadMapData(false);
}

function normalizeDeviceIconSize(value) {
    const size = Math.round(Number(value));
    return Number.isInteger(size) && size >= MIN_DEVICE_ICON_SIZE && size <= MAX_DEVICE_ICON_SIZE
        ? size
        : DEFAULT_DEVICE_ICON_SIZE;
}

function getDeviceIconSize(baseSize = DEFAULT_DEVICE_ICON_SIZE) {
    const normalized = normalizeDeviceIconSize(baseSize);
    const zoom = map.getZoom();
    const zoomDelta = zoom - BASE_STYLE_ZOOM;
    const scale = zoomDelta < 0
        ? Math.max(0.68, 1 + zoomDelta * 0.055)
        : Math.min(1.45, 1 + zoomDelta * 0.05);
    return Math.max(10, Math.round(normalized * scale));
}

function createDeviceIcon(type, visible = true, baseSize = DEFAULT_DEVICE_ICON_SIZE, isMoving = false) {
    const size = getDeviceIconSize(normalizeDeviceIconSize(baseSize));
    const fontSize = Math.max(8, Math.round(size * 0.46));
    const icon = type === 'radio' ? 'fa-tower-broadcast' : 'fa-camera';
    const classes = ['camera-icon-div'];
    if (type === 'radio') classes.push('radio-icon-div');
    if (!visible) classes.push('hidden-marker');
    if (isMoving) classes.push('moving-marker');
    return L.divIcon({
        className: '',
        html: `<div class="${classes.join(' ')}" style="--device-icon-size:${size}px;--device-icon-font-size:${fontSize}px"><i class="fa-solid ${icon}" aria-hidden="true"></i></div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
        popupAnchor: [0, -Math.round(size * 0.58)]
    });
}

function addCameraToMap(data, render = true) {
    return addDeviceToMap('camera', data, render);
}

function addDeviceToMap(type, data, render = true) {
    if (!data || data.id === null || data.id === undefined) return false;
    const coordinates = getCameraCoordinates(data);
    if (!coordinates) return false;

    data.lat = coordinates.lat;
    data.lng = coordinates.lng;
    data.iconSize = normalizeDeviceIconSize(data.iconSize);
    const visible = data.isVisible !== false;
    const collection = type === 'radio' ? radios : cameras;
    const marker = L.marker([coordinates.lat, coordinates.lng], {
        icon: createDeviceIcon(type, visible, data.iconSize)
    }).addTo(map);

    marker.on('click', event => {
        if (activeMode === 'draw-fiber') {
            L.DomEvent.stopPropagation(event);
            addDrawPoint(marker.getLatLng());
            return;
        }
        if (activeMode === 'append-fiber') {
            L.DomEvent.stopPropagation(event);
            appendRoutePoint(marker.getLatLng());
            return;
        }
        if (activeMode !== null || Date.now() - lastDeviceDragEndAt < 300) {
            L.DomEvent.stopPropagation(event);
            return;
        }
        openDeviceDetailsDialog('edit', type, null, data.id);
    });

    collection[data.id] = {
        data,
        marker,
        visible,
        renderedIconSize: getDeviceIconSize(data.iconSize)
    };
    if (render) renderDeviceList(type);
    return true;
}

function renderCamerasList() {
    renderDeviceList('camera');
}

function renderRadiosList() {
    renderDeviceList('radio');
}

function renderDeviceList(type) {
    const collection = type === 'radio' ? radios : cameras;
    const labels = getDeviceLabels(type);
    const list = document.getElementById(type === 'radio' ? 'radios-list' : 'cameras-list');
    const countBadge = document.getElementById(type === 'radio' ? 'radios-count' : 'cameras-count');
    const items = Object.values(collection);
    if (countBadge) countBadge.textContent = String(items.length);

    const query = searchFilters[type].trim().toLowerCase();
    const filtered = query
        ? items.filter(({ data }) => (data.name || `${labels.nom} #${data.id}`).toLowerCase().includes(query))
        : items;

    list.replaceChildren();
    if (!filtered.length) {
        const empty = document.createElement('div');
        empty.className = 'list-empty';
        empty.textContent = items.length
            ? 'Brak wyników dla podanego filtra.'
            : (type === 'radio' ? 'Brak urządzeń radiowych w projekcie.' : 'Brak kamer w projekcie.');
        list.appendChild(empty);
        return;
    }

    filtered.forEach(({ data, visible }) => {
        const item = document.createElement('div');
        item.className = `element-item${visible ? '' : ' is-hidden'}`;
        item.dataset.id = data.id;

        const name = data.name || `${labels.nom} #${data.id}`;
        const color = document.createElement('div');
        color.className = 'item-color';
        color.style.backgroundColor = type === 'radio' ? '#8b5cf6' : '#3b82f6';

        const label = document.createElement('span');
        label.className = 'item-name';
        label.title = name;
        label.textContent = name;

        const photoCount = getDevicePhotos(data).length;
        const meta = document.createElement('span');
        meta.className = 'item-meta';
        if (photoCount > 0) {
            meta.innerHTML = `<i class="fa-regular fa-image" aria-hidden="true"></i> ${photoCount}`;
            meta.title = `Liczba zdjęć: ${photoCount}`;
        }

        const actions = document.createElement('div');
        actions.className = 'item-actions';

        const visibilityButton = document.createElement('button');
        visibilityButton.type = 'button';
        visibilityButton.className = `vis-btn${visible ? '' : ' hidden-icon'}`;
        visibilityButton.title = visible ? 'Ukryj na mapie' : 'Pokaż na mapie';
        visibilityButton.innerHTML = visible
            ? '<i class="fa-solid fa-eye" aria-hidden="true"></i>'
            : '<i class="fa-solid fa-eye-slash" aria-hidden="true"></i>';
        actions.appendChild(visibilityButton);

        const editButton = document.createElement('button');
        editButton.type = 'button';
        editButton.className = `vis-btn edit-${type}-btn`;
        editButton.title = isAdmin ? 'Szczegóły i edycja' : 'Szczegóły i rozmiar ikony';
        editButton.innerHTML = isAdmin
            ? '<i class="fa-solid fa-pen" aria-hidden="true"></i>'
            : '<i class="fa-solid fa-sliders" aria-hidden="true"></i>';
        actions.appendChild(editButton);

        item.append(color, label);
        if (photoCount > 0) item.appendChild(meta);
        item.appendChild(actions);

        visibilityButton.addEventListener('click', e => {
            e.stopPropagation();
            toggleDeviceVisibility(type, data.id);
        });
        editButton.addEventListener('click', e => {
            e.stopPropagation();
            if (activeMode !== null) exitMode();
            openDeviceDetailsDialog('edit', type, null, data.id);
        });
        item.addEventListener('click', () => {
            map.panTo([data.lat, data.lng], { animate: true });
            highlightDevice(type, data.id);
        });
        list.appendChild(item);
    });
}

function highlightDevice(type, id) {
    const listId = type === 'radio' ? 'radios-list' : 'cameras-list';
    document.querySelectorAll(`#${listId} .element-item`).forEach(el => el.classList.remove('highlighted'));
    const el = document.querySelector(`#${listId} .element-item[data-id="${id}"]`);
    if (el) el.classList.add('highlighted');
}

function toggleDeviceVisibility(type, id) {
    const collection = type === 'radio' ? radios : cameras;
    const device = collection[id];
    if (!device) return;
    const previousVisible = device.visible;
    device.visible = !device.visible;
    device.data.isVisible = device.visible;
    const isMoving = activeDeviceMove?.marker === device.marker;
    device.marker.setIcon(createDeviceIcon(type, device.visible, device.data.iconSize, isMoving));
    if (isMoving) device.marker.dragging.enable();
    device.renderedIconSize = getDeviceIconSize(device.data.iconSize);
    renderDeviceList(type);
    if (isAdmin) persistDeviceVisibility(type, id, previousVisible);
}

function setAllDevicesVisible(type, visible) {
    const collection = type === 'radio' ? radios : cameras;
    Object.entries(collection).forEach(([id, device]) => {
        const previousVisible = device.visible;
        device.visible = visible;
        device.data.isVisible = visible;
        const isMoving = activeDeviceMove?.marker === device.marker;
        device.marker.setIcon(createDeviceIcon(type, visible, device.data.iconSize, isMoving));
        if (isMoving) device.marker.dragging.enable();
        device.renderedIconSize = getDeviceIconSize(device.data.iconSize);
        if (isAdmin && previousVisible !== visible) persistDeviceVisibility(type, id, previousVisible);
    });
    renderDeviceList(type);
}

async function persistDeviceVisibility(type, id, previousVisible) {
    const collection = type === 'radio' ? radios : cameras;
    const labels = getDeviceLabels(type);
    const device = collection[id];
    if (!device) return;
    try {
        const response = await apiFetch(`/api/map/${labels.resource}/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(buildDevicePayload(device.data))
        });
        await ensureResponseOk(response, `Aktualizacja widoczności ${labels.gen}`);
        device.data = await response.json();
    } catch (error) {
        console.error(`Nie udało się zapisać widoczności ${labels.gen}:`, error);
        device.visible = previousVisible;
        device.data.isVisible = previousVisible;
        device.marker.setIcon(createDeviceIcon(type, previousVisible, device.data.iconSize));
        device.renderedIconSize = getDeviceIconSize(device.data.iconSize);
        renderDeviceList(type);
        setStatus(`Nie udało się zapisać widoczności ${labels.gen}`, 3000, 'error');
    }
}

function handleAddDevice(type) {
    if (!isAdmin) return;
    const mode = `add-${type}`;
    if (activeMode === mode) {
        exitMode(true);
        return;
    }
    exitMode();
    map.closePopup();
    activeMode = mode;
    setCursor('crosshair');
    document.getElementById(`btn-add-${type}`).classList.add('active');
    updateActiveModeBanner();
}

function getDevicePhotos(data) {
    if (Array.isArray(data?.photos)) return [...data.photos];
    return data?.photoBase64 ? [data.photoBase64] : [];
}

function updateDeviceSizePreview(type, sizeValue) {
    const normalized = normalizeDeviceIconSize(sizeValue);
    document.getElementById('device-size-value').textContent = `${normalized} px`;
    const preview = document.getElementById('device-size-preview');
    const clampedPreview = Math.min(44, Math.max(16, Math.round(normalized * 0.72)));
    preview.className = `device-size-preview${type === 'radio' ? ' radio' : ''}`;
    preview.style.width = `${clampedPreview}px`;
    preview.style.height = `${clampedPreview}px`;
    preview.style.fontSize = `${Math.max(9, Math.round(clampedPreview * 0.46))}px`;
    preview.innerHTML = `<i class="fa-solid ${type === 'radio' ? 'fa-tower-broadcast' : 'fa-camera'}" aria-hidden="true"></i>`;
}

function renderDevicePhotos() {
    const gallery = document.getElementById('cam-photo-gallery');
    const counter = document.getElementById('device-photo-counter');
    const clearBtn = document.getElementById('cam-photo-clear');

    if (counter) counter.textContent = `${devicePhotos.length} / ${MAX_DEVICE_PHOTOS}`;
    if (clearBtn) clearBtn.disabled = devicePhotos.length === 0 || !isAdmin;

    gallery.replaceChildren();
    if (!devicePhotos.length) {
        const empty = document.createElement('div');
        empty.className = 'photo-placeholder photo-gallery-empty';
        empty.innerHTML = '<i class="fa-regular fa-images" aria-hidden="true"></i> Brak dodanych zdjęć';
        gallery.appendChild(empty);
        return;
    }

    devicePhotos.forEach((photo, index) => {
        const tile = document.createElement('div');
        tile.className = 'photo-tile';

        const image = document.createElement('img');
        image.className = 'photo-thumbnail';
        image.src = photo;
        image.alt = `Zdjęcie urządzenia ${index + 1} z ${devicePhotos.length}`;
        image.tabIndex = 0;
        image.setAttribute('role', 'button');
        image.setAttribute('aria-haspopup', 'dialog');
        image.addEventListener('click', () => openPhotoLightbox(index, image));
        image.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                openPhotoLightbox(index, image);
            }
        });

        const zoomHint = document.createElement('span');
        zoomHint.className = 'photo-zoom-hint';
        zoomHint.innerHTML = '<i class="fa-solid fa-magnifying-glass-plus" aria-hidden="true"></i>';
        tile.append(image, zoomHint);

        if (isAdmin) {
            const remove = document.createElement('button');
            remove.className = 'photo-remove';
            remove.type = 'button';
            remove.title = `Usuń zdjęcie ${index + 1}`;
            remove.setAttribute('aria-label', `Usuń zdjęcie ${index + 1}`);
            remove.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i>';
            remove.addEventListener('click', event => {
                event.stopPropagation();
                devicePhotos.splice(index, 1);
                renderDevicePhotos();
            });
            tile.appendChild(remove);
        }
        gallery.appendChild(tile);
    });
}

function openDeviceDetailsDialog(mode, type, latlng, id) {
    map.closePopup();
    cameraDialogMode = mode;
    dialogDeviceType = type;
    devicePhotos = [];
    editingDeviceOriginalIconSize = null;

    const collection = type === 'radio' ? radios : cameras;
    const labels = getDeviceLabels(type);

    const dialog = document.getElementById('camera-dialog');
    const title = document.getElementById('camera-dialog-title');
    const badge = document.getElementById('device-dialog-badge');
    const nameIn = document.getElementById('cam-name');
    const descIn = document.getElementById('cam-desc');
    const nameLabel = document.getElementById('device-name-label');
    const descriptionLabel = document.getElementById('device-description-label');
    const photoLabel = document.getElementById('device-photo-label');
    const photoClearButton = document.getElementById('cam-photo-clear');
    const latEl = document.getElementById('cam-lat-display');
    const lngEl = document.getElementById('cam-lng-display');
    const deleteBtn = document.getElementById('cam-delete-btn');
    const photoInput = document.getElementById('cam-photo-input');
    const photoGroup = photoInput.closest('.form-group');
    const saveButton = document.getElementById('cam-save-btn');
    const sizeInput = document.getElementById('device-size');
    const moveButton = document.getElementById('move-device-btn');

    badge.className = `dialog-type-badge ${type}`;
    badge.innerHTML = `<i class="fa-solid ${type === 'radio' ? 'fa-tower-broadcast' : 'fa-camera'}" aria-hidden="true"></i>`;
    nameLabel.textContent = `Nazwa ${labels.gen}`;
    nameIn.placeholder = `Wpisz nazwę ${labels.gen}`;
    descriptionLabel.textContent = `Opis ${labels.gen}`;
    descIn.placeholder = `Opis / lokalizacja ${labels.gen}…`;
    photoLabel.textContent = `Zdjęcia ${labels.gen}`;

    sizeInput.value = String(DEFAULT_DEVICE_ICON_SIZE);

    if (mode === 'add') {
        title.textContent = type === 'radio' ? 'Nowe radio' : 'Nowa kamera';
        nameIn.value = '';
        descIn.value = '';
        pendingCameraLatLng = latlng;
        latEl.textContent = latlng.lat.toFixed(6);
        lngEl.textContent = latlng.lng.toFixed(6);
        editingDeviceId = null;
        deleteBtn.classList.add('hidden');
        moveButton.classList.add('hidden');
    } else {
        const device = collection[id];
        if (!device) {
            setStatus(`Nie znaleziono ${labels.gen}`, 3000, 'error');
            return;
        }
        title.textContent = `Szczegóły ${labels.gen}`;
        nameIn.value = device.data.name || '';
        descIn.value = device.data.description || '';
        editingDeviceOriginalIconSize = normalizeDeviceIconSize(device.data.iconSize);
        sizeInput.value = String(editingDeviceOriginalIconSize);
        latEl.textContent = Number(device.data.lat).toFixed(6);
        lngEl.textContent = Number(device.data.lng).toFixed(6);
        editingDeviceId = id;
        devicePhotos = getDevicePhotos(device.data);
        deleteBtn.classList.toggle('hidden', !isAdmin);
        moveButton.classList.toggle('hidden', !isAdmin);
    }

    renderDevicePhotos();
    updateDeviceSizePreview(type, sizeInput.value);

    const sizeOnly = mode === 'edit' && !isAdmin;
    nameIn.disabled = sizeOnly;
    descIn.disabled = sizeOnly;
    photoInput.disabled = sizeOnly;
    photoClearButton.disabled = sizeOnly || devicePhotos.length === 0;
    photoGroup.querySelector('.photo-buttons').classList.toggle('hidden', sizeOnly);
    saveButton.disabled = false;
    saveButton.innerHTML = sizeOnly
        ? '<i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> Zapisz rozmiar'
        : '<i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> Zapisz';
    deleteBtn.disabled = false;
    deleteBtn.innerHTML = `<i class="fa-solid fa-trash" aria-hidden="true"></i> Usuń ${labels.acc}`;
    photoInput.value = '';
    dialog.classList.remove('hidden');
    if (!sizeOnly) nameIn.focus();
}

function revertDeviceSizePreview() {
    if (cameraDialogMode === 'edit' && editingDeviceId !== null && editingDeviceOriginalIconSize !== null) {
        const collection = dialogDeviceType === 'radio' ? radios : cameras;
        const device = collection[editingDeviceId];
        if (device) {
            device.marker.setIcon(createDeviceIcon(dialogDeviceType, device.visible, editingDeviceOriginalIconSize));
            device.renderedIconSize = getDeviceIconSize(editingDeviceOriginalIconSize);
        }
    }
}

function closeCameraDialog(skipRevert = false) {
    if (!skipRevert) revertDeviceSizePreview();
    document.getElementById('camera-dialog').classList.add('hidden');
    pendingCameraLatLng = null;
    devicePhotos = [];
    editingDeviceId = null;
    editingDeviceOriginalIconSize = null;
}

function renderLightboxImage() {
    if (!devicePhotos.length) {
        closePhotoLightbox();
        return;
    }
    if (lightboxIndex < 0) lightboxIndex = devicePhotos.length - 1;
    if (lightboxIndex >= devicePhotos.length) lightboxIndex = 0;

    const image = document.getElementById('photo-lightbox-image');
    const counter = document.getElementById('photo-lightbox-counter');
    const prevBtn = document.getElementById('photo-lightbox-prev');
    const nextBtn = document.getElementById('photo-lightbox-next');

    image.src = devicePhotos[lightboxIndex];
    image.alt = `Zdjęcie urządzenia ${lightboxIndex + 1} z ${devicePhotos.length}`;
    counter.textContent = `${lightboxIndex + 1} / ${devicePhotos.length}`;
    const hasMultiple = devicePhotos.length > 1;
    prevBtn.classList.toggle('hidden', !hasMultiple);
    nextBtn.classList.toggle('hidden', !hasMultiple);
}

function openPhotoLightbox(index, returnFocus) {
    if (!devicePhotos.length) return;
    lightboxIndex = index;
    photoLightboxReturnFocus = returnFocus;
    renderLightboxImage();
    document.getElementById('photo-lightbox').classList.remove('hidden');
    document.getElementById('photo-lightbox-close').focus();
}

function closePhotoLightbox() {
    const lightbox = document.getElementById('photo-lightbox');
    if (lightbox.classList.contains('hidden')) return;
    lightbox.classList.add('hidden');
    document.getElementById('photo-lightbox-image').src = '';
    if (photoLightboxReturnFocus?.isConnected) photoLightboxReturnFocus.focus();
    photoLightboxReturnFocus = null;
}

function startDeviceMove() {
    if (!isAdmin || cameraDialogMode !== 'edit') return;
    const type = dialogDeviceType;
    const id = editingDeviceId;
    const collection = type === 'radio' ? radios : cameras;
    const device = collection[id];
    if (!device) return;

    closeCameraDialog(false);
    exitMode();
    map.closePopup();

    const marker = device.marker;
    const labels = getDeviceLabels(type);
    const label = device.data.name || `${labels.nom} #${device.data.id}`;
    const original = marker.getLatLng();

    const dragMoveHandler = () => {
        if (activeDeviceMove) updateActiveModeBanner();
    };
    const dragEndHandler = () => {
        lastDeviceDragEndAt = Date.now();
        if (activeDeviceMove) updateActiveModeBanner();
    };

    activeDeviceMove = {
        type,
        id,
        label,
        marker,
        original,
        saving: false,
        dragMoveHandler,
        dragEndHandler
    };
    activeMode = 'move-device';
    marker.setIcon(createDeviceIcon(type, device.visible, device.data.iconSize, true));
    marker.dragging.enable();
    marker.on('drag', dragMoveHandler);
    marker.on('dragend', dragEndHandler);
    setCursor('move');
    updateActiveModeBanner();
}

function cancelDeviceMove(showMessage = true, restorePosition = true) {
    if (!activeDeviceMove || activeDeviceMove.saving) return;
    const move = activeDeviceMove;
    activeDeviceMove = null;
    move.marker.off('drag', move.dragMoveHandler);
    move.marker.off('dragend', move.dragEndHandler);
    move.marker.dragging.disable();
    if (restorePosition) move.marker.setLatLng(move.original);

    const collection = move.type === 'radio' ? radios : cameras;
    const device = collection[move.id];
    if (device) {
        move.marker.setIcon(createDeviceIcon(move.type, device.visible, device.data.iconSize, false));
        device.renderedIconSize = getDeviceIconSize(device.data.iconSize);
    }

    if (activeMode === 'move-device') activeMode = null;
    setCursor(null);
    hideModeBanner();
    if (showMessage) setStatus('Przesuwanie urządzenia anulowane', 2500, 'info');
}

async function saveDevicePosition() {
    const move = activeDeviceMove;
    if (!move || !isAdmin || move.saving) return;
    const position = move.marker.getLatLng();
    const labels = getDeviceLabels(move.type);
    move.saving = true;
    move.marker.dragging.disable();
    updateActiveModeBanner();

    try {
        const response = await apiFetch(`/api/map/${labels.resource}/${move.id}/position`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ lat: position.lat, lng: position.lng })
        });
        await ensureResponseOk(response, 'Zapisywanie pozycji urządzenia');
        const updated = await response.json();
        const collection = move.type === 'radio' ? radios : cameras;
        const device = collection[move.id];
        if (device) {
            device.data = updated;
            move.marker.setLatLng([updated.lat, updated.lng]);
            renderDeviceList(move.type);
        }
        move.saving = false;
        cancelDeviceMove(false, false);
        setStatus('Pozycja urządzenia została zapisana', 2500, 'success');
    } catch (error) {
        console.error('Nie udało się zapisać pozycji urządzenia:', error);
        move.saving = false;
        cancelDeviceMove(false, true);
        setStatus(`Nie udało się zapisać pozycji urządzenia: ${error.message}`, 5000, 'error');
    }
}

async function saveCameraDialog() {
    if (isSavingDevice) return;
    const name = document.getElementById('cam-name').value.trim();
    const desc = document.getElementById('cam-desc').value.trim();
    const iconSize = normalizeDeviceIconSize(document.getElementById('device-size').value);
    const type = dialogDeviceType;
    const labels = getDeviceLabels(type);
    const collection = type === 'radio' ? radios : cameras;
    const saveBtn = document.getElementById('cam-save-btn');

    if (cameraDialogMode === 'add' || isAdmin) {
        if (!name) {
            setStatus(`Podaj nazwę ${labels.gen}`, 3000, 'warning');
            document.getElementById('cam-name').focus();
            return;
        }
    }

    isSavingDevice = true;
    saveBtn.disabled = true;

    try {
        if (cameraDialogMode === 'add') {
            if (!isAdmin) return;
            if (!isValidProjectId(projectId)) {
                setStatus('Projekt jest jeszcze ładowany. Spróbuj ponownie za chwilę.', 3000, 'warning');
                return;
            }
            if (!pendingCameraLatLng) {
                setStatus('Brak współrzędnych — kliknij najpierw na mapę', 3000, 'warning');
                return;
            }
            const payload = {
                projectId: Number(projectId),
                lat: Number(pendingCameraLatLng.lat),
                lng: Number(pendingCameraLatLng.lng),
                name,
                description: desc || null,
                photos: [...devicePhotos],
                iconSize,
                isVisible: true
            };
            const res = await apiFetch(`/api/map/${labels.resource}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            await ensureResponseOk(res, `Zapis ${labels.gen}`);
            const saved = await res.json();
            addDeviceToMap(type, saved);
            closeCameraDialog(true);
            setStatus(labels.added, 2500, 'success');
        } else {
            const device = collection[editingDeviceId];
            if (!device) return;
            if (!isAdmin) {
                const res = await apiFetch(`/api/map/${labels.resource}/${editingDeviceId}/icon-size`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ iconSize })
                });
                await ensureResponseOk(res, `Aktualizacja rozmiaru ${labels.gen}`);
                device.data = await res.json();
                device.marker.setIcon(createDeviceIcon(type, device.visible, device.data.iconSize));
                device.renderedIconSize = getDeviceIconSize(device.data.iconSize);
                closeCameraDialog(true);
                setStatus(labels.sizeUpdated, 2500, 'success');
                return;
            }
            const previousData = { ...device.data };
            const payload = {
                projectId: Number(projectId),
                name,
                description: desc || null,
                photos: [...devicePhotos],
                lat: Number(device.data.lat),
                lng: Number(device.data.lng),
                isVisible: device.visible,
                iconSize
            };
            try {
                const res = await apiFetch(`/api/map/${labels.resource}/${editingDeviceId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                await ensureResponseOk(res, `Aktualizacja ${labels.gen}`);
                const updated = await res.json();
                device.data = updated;
                device.marker.setIcon(createDeviceIcon(type, device.visible, device.data.iconSize));
                device.renderedIconSize = getDeviceIconSize(device.data.iconSize);
                renderDeviceList(type);
                closeCameraDialog(true);
                setStatus(labels.updated, 2500, 'success');
            } catch (error) {
                device.data = previousData;
                device.marker.setIcon(createDeviceIcon(type, device.visible, device.data.iconSize));
                device.renderedIconSize = getDeviceIconSize(device.data.iconSize);
                renderDeviceList(type);
                throw error;
            }
        }
    } catch (error) {
        console.error(`Błąd zapisu ${labels.gen}:`, error);
        setStatus(`Błąd zapisu ${labels.gen}: ${error.message}`, 5000, 'error');
    } finally {
        isSavingDevice = false;
        saveBtn.disabled = false;
    }
}

async function deleteDevice(type, id) {
    if (!isAdmin || isSavingDevice) return;
    const collection = type === 'radio' ? radios : cameras;
    const labels = getDeviceLabels(type);
    const device = collection[id];
    if (!device || !confirm(`Czy na pewno usunąć ${labels.acc} „${device.data.name || id}”?`)) return;

    const deleteBtn = document.getElementById('cam-delete-btn');
    isSavingDevice = true;
    deleteBtn.disabled = true;
    try {
        const response = await apiFetch(`/api/map/${labels.resource}/${id}`, { method: 'DELETE' });
        await ensureResponseOk(response, `Usuwanie ${labels.gen}`);
        map.removeLayer(device.marker);
        delete collection[id];
        closeCameraDialog(true);
        renderDeviceList(type);
        setStatus(labels.deleted, 2500, 'success');
    } catch (error) {
        console.error(`Błąd usuwania ${labels.gen}:`, error);
        setStatus(`Błąd usuwania ${labels.gen}`, 3500, 'error');
    } finally {
        isSavingDevice = false;
        deleteBtn.disabled = false;
    }
}

function normalizeFiberThickness(value) {
    const requested = Math.round(Number(value));
    return Number.isInteger(requested) && requested >= 1 && requested <= 12 ? requested : 3;
}

function getFiberStrokeWeight(thickness) {
    const t = normalizeFiberThickness(thickness);
    const base = 1.4 + (t - 1) * 0.96;
    const zoomDelta = map.getZoom() - BASE_STYLE_ZOOM;
    const zoomFactor = zoomDelta < 0
        ? Math.max(0.8, 1 + zoomDelta * 0.05)
        : Math.min(1.45, 1 + zoomDelta * 0.05);
    return Number((base * zoomFactor).toFixed(2));
}

function parsePoints(pathJson) {
    let parsed;
    try {
        parsed = typeof pathJson === 'string' ? JSON.parse(pathJson) : pathJson;
    } catch (error) {
        console.error('Nieprawidłowy JSON trasy światłowodu:', error);
        return [];
    }
    if (!Array.isArray(parsed)) return [];

    const points = parsed.filter(point =>
        Array.isArray(point) && point.length === 2 &&
        (typeof point[0] === 'number' || (typeof point[0] === 'string' && point[0].trim() !== '')) &&
        (typeof point[1] === 'number' || (typeof point[1] === 'string' && point[1].trim() !== '')) &&
        Number.isFinite(Number(point[0])) && Number.isFinite(Number(point[1])) &&
        Number(point[0]) >= -90 && Number(point[0]) <= 90 &&
        Number(point[1]) >= -180 && Number(point[1]) <= 180
    ).map(point => [Number(point[0]), Number(point[1])]);

    if (points.length !== parsed.length || points.length < 2) return [];
    return points;
}

function addFiberToMap(data, render = true) {
    if (!data || data.id === null || data.id === undefined) return false;
    const points = parsePoints(data.pathJson);
    if (!points.length) return false;

    const visible = data.isVisible !== false;
    const color = /^#[0-9a-fA-F]{6}$/.test(data.color) ? data.color : '#2563eb';
    const thickness = normalizeFiberThickness(data.thickness);
    data.pathJson = JSON.stringify(points);
    data.color = color;
    data.thickness = thickness;

    const polyline = L.polyline(points, {
        color,
        weight: getFiberStrokeWeight(thickness),
        opacity: visible ? 0.95 : 0.18,
        lineCap: 'round',
        lineJoin: 'round',
        renderer: canvasRenderer
    }).addTo(map);

    polyline.bindPopup(() => createFiberPopupContent(fibers[data.id]?.data || data), {
        className: 'custom-leaflet-popup'
    });

    polyline.on('popupopen', () => {
        if (activeMode !== null) polyline.closePopup();
    });

    polyline.on('click', event => {
        if (activeMode === 'select-fiber') {
            L.DomEvent.stopPropagation(event);
            polyline.closePopup();
            handleFiberSelected(data.id);
        } else if (activeMode === 'select-fiber-end' || activeMode === 'vertex-delete' || activeMode === 'move-device') {
            L.DomEvent.stopPropagation(event);
            polyline.closePopup();
        } else if (activeMode === 'append-fiber') {
            L.DomEvent.stopPropagation(event);
            polyline.closePopup();
            appendRoutePoint(event.latlng);
        } else if (activeMode === 'draw-fiber') {
            L.DomEvent.stopPropagation(event);
            polyline.closePopup();
            addDrawPoint(event.latlng);
        } else if (activeMode !== null) {
            L.DomEvent.stopPropagation(event);
            polyline.closePopup();
        }
    });

    polyline.on('mouseover', () => highlightFiber(data.id));
    polyline.on('mouseout', () => {
        document.querySelectorAll('#fibers-list .element-item').forEach(el => el.classList.remove('highlighted'));
    });

    fibers[data.id] = { data, polyline, visible };
    if (render) {
        renderFibersList();
        updateFiberToolStates();
    }
    return true;
}

function createFiberPopupContent(data) {
    const content = document.createElement('div');
    content.className = 'fiber-popup-body';

    const header = document.createElement('div');
    header.className = 'fiber-popup-header';
    const swatch = document.createElement('span');
    swatch.className = 'fiber-popup-swatch';
    swatch.style.backgroundColor = data.color || '#2563eb';
    const titleWrap = document.createElement('div');
    const label = document.createElement('div');
    label.className = 'fiber-popup-eyebrow';
    label.textContent = 'Światłowód';
    const name = document.createElement('strong');
    name.className = 'fiber-popup-name';
    name.textContent = data.name || `Światłowód #${data.id}`;
    titleWrap.append(label, name);
    header.append(swatch, titleWrap);

    const control = document.createElement('div');
    control.className = 'fiber-popup-control';
    const labelRow = document.createElement('div');
    labelRow.className = 'fiber-popup-label-row';
    const thicknessTitle = document.createElement('span');
    thicknessTitle.textContent = 'Grubość linii';
    const thicknessValue = document.createElement('strong');
    thicknessValue.className = 'fiber-popup-value';
    thicknessValue.textContent = `${normalizeFiberThickness(data.thickness)} px`;
    labelRow.append(thicknessTitle, thicknessValue);

    const thickness = document.createElement('input');
    thickness.type = 'range';
    thickness.min = '1';
    thickness.max = '12';
    thickness.step = '1';
    thickness.value = String(normalizeFiberThickness(data.thickness));
    thickness.setAttribute('aria-label', 'Grubość linii światłowodu');

    thickness.addEventListener('input', () => {
        const val = normalizeFiberThickness(thickness.value);
        thicknessValue.textContent = `${val} px`;
        const fiber = fibers[data.id];
        if (fiber) fiber.polyline.setStyle({ weight: getFiberStrokeWeight(val) });
    });

    thickness.addEventListener('change', async () => {
        await persistFiberThickness(data.id, normalizeFiberThickness(thickness.value), thickness, thicknessValue);
    });

    control.append(labelRow, thickness);

    if (isAdmin) {
        const editButton = document.createElement('button');
        editButton.type = 'button';
        editButton.className = 'fiber-popup-edit';
        editButton.innerHTML = '<i class="fa-solid fa-sliders" aria-hidden="true"></i> Edytuj parametry';
        editButton.addEventListener('click', event => {
            event.stopPropagation();
            map.closePopup();
            openFiberDialog(data.id);
        });
        control.appendChild(editButton);
    }

    content.append(header, control);
    return content;
}

async function persistFiberThickness(id, thickness, sliderEl = null, valueEl = null) {
    const fb = fibers[id];
    if (!fb || !Number.isInteger(thickness) || thickness < 1 || thickness > 12) return;

    const seq = (fiberThicknessSeq[id] || 0) + 1;
    fiberThicknessSeq[id] = seq;
    const previousThickness = normalizeFiberThickness(fb.data.thickness);
    fb.data.thickness = thickness;
    fb.polyline.setStyle({ weight: getFiberStrokeWeight(thickness) });

    try {
        const response = await apiFetch(`/api/map/fibers/${id}/thickness`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ thickness })
        });
        await ensureResponseOk(response, 'Aktualizacja grubości światłowodu');
        const updated = await response.json();
        if (fiberThicknessSeq[id] !== seq) return;
        fb.data = updated;
        fb.polyline.setStyle({ weight: getFiberStrokeWeight(fb.data.thickness) });
        if (sliderEl) sliderEl.value = String(normalizeFiberThickness(fb.data.thickness));
        if (valueEl) valueEl.textContent = `${normalizeFiberThickness(fb.data.thickness)} px`;
        setStatus(`Grubość światłowodu zapisana (${fb.data.thickness} px)`, 2200, 'success');
    } catch (error) {
        if (fiberThicknessSeq[id] !== seq) return;
        fb.data.thickness = previousThickness;
        fb.polyline.setStyle({ weight: getFiberStrokeWeight(previousThickness) });
        if (sliderEl) sliderEl.value = String(previousThickness);
        if (valueEl) valueEl.textContent = `${previousThickness} px`;
        console.error('Nie udało się zapisać grubości światłowodu:', error);
        setStatus(`Nie udało się zapisać grubości światłowodu: ${error.message}`, 4000, 'error');
    }
}

function refreshFiberPolyline(id, rebuildPopup = false) {
    const fb = fibers[id];
    if (!fb) return;
    const points = parsePoints(fb.data.pathJson);
    if (points.length < 2) return;
    if (fb.polyline) {
        fb.polyline.setLatLngs(points);
        fb.polyline.setStyle({
            color: fb.data.color || '#2563eb',
            weight: getFiberStrokeWeight(fb.data.thickness),
            opacity: fb.visible ? 0.95 : 0.18
        });
        if (rebuildPopup && fb.polyline.isPopupOpen()) {
            fb.polyline.setPopupContent(createFiberPopupContent(fb.data));
        }
    }
}

function refreshZoomDependentStyles() {
    Object.values(fibers).forEach(({ data, polyline }) => {
        polyline.setStyle({ weight: getFiberStrokeWeight(data.thickness) });
    });

    if (fiberDrawLine) {
        const drawingThickness = activeMode === 'draw-fiber'
            ? normalizeFiberThickness(document.getElementById('fiber-draw-thickness').value)
            : (activeFiberId && fibers[activeFiberId] ? fibers[activeFiberId].data.thickness : 3);
        fiberDrawLine.setStyle({ weight: getFiberStrokeWeight(drawingThickness) });
    }
    if (fiberRubberLine) {
        const drawingThickness = activeMode === 'draw-fiber'
            ? normalizeFiberThickness(document.getElementById('fiber-draw-thickness').value)
            : (activeFiberId && fibers[activeFiberId] ? fibers[activeFiberId].data.thickness : 3);
        fiberRubberLine.setStyle({ weight: Math.max(2, getFiberStrokeWeight(drawingThickness) * 0.85) });
    }

    const refreshDeviceIcons = (collection, type) => {
        Object.values(collection).forEach(device => {
            const iconSize = getDeviceIconSize(device.data.iconSize);
            if (device.renderedIconSize === iconSize) return;
            const isMoving = activeDeviceMove?.marker === device.marker;
            device.marker.setIcon(createDeviceIcon(type, device.visible, device.data.iconSize, isMoving));
            if (isMoving && !activeDeviceMove.saving) {
                device.marker.dragging.enable();
            }
            device.renderedIconSize = iconSize;
        });
    };
    refreshDeviceIcons(cameras, 'camera');
    refreshDeviceIcons(radios, 'radio');
}

map.on('zoomend', refreshZoomDependentStyles);

function renderFibersList() {
    const list = document.getElementById('fibers-list');
    const countBadge = document.getElementById('fibers-count');
    const items = Object.values(fibers);
    if (countBadge) countBadge.textContent = String(items.length);

    const query = searchFilters.fiber.trim().toLowerCase();
    const filtered = query
        ? items.filter(({ data }) => (data.name || `Światłowód #${data.id}`).toLowerCase().includes(query))
        : items;

    list.replaceChildren();
    if (!filtered.length) {
        const empty = document.createElement('div');
        empty.className = 'list-empty';
        empty.textContent = items.length
            ? 'Brak wyników dla podanego filtra.'
            : 'Brak światłowodów w projekcie.';
        list.appendChild(empty);
        return;
    }

    filtered.forEach(({ data, visible }) => {
        const item = document.createElement('div');
        item.className = `element-item${visible ? '' : ' is-hidden'}`;
        item.dataset.id = data.id;

        const name = data.name || `Światłowód #${data.id}`;
        const color = /^#[0-9a-fA-F]{6}$/.test(data.color) ? data.color : '#2563eb';
        const colorSwatch = document.createElement('div');
        colorSwatch.className = 'item-fiber-swatch';
        colorSwatch.style.backgroundColor = color;

        const label = document.createElement('span');
        label.className = 'item-name';
        label.title = name;
        label.textContent = name;

        const meta = document.createElement('span');
        meta.className = 'item-meta';
        meta.textContent = `${normalizeFiberThickness(data.thickness)}px`;
        meta.title = `Grubość: ${normalizeFiberThickness(data.thickness)} px`;

        const actions = document.createElement('div');
        actions.className = 'item-actions';

        const visibilityButton = document.createElement('button');
        visibilityButton.type = 'button';
        visibilityButton.className = `vis-btn${visible ? '' : ' hidden-icon'}`;
        visibilityButton.title = visible ? 'Ukryj' : 'Pokaż';
        visibilityButton.innerHTML = visible
            ? '<i class="fa-solid fa-eye" aria-hidden="true"></i>'
            : '<i class="fa-solid fa-eye-slash" aria-hidden="true"></i>';
        actions.appendChild(visibilityButton);

        const editButton = document.createElement('button');
        editButton.type = 'button';
        editButton.className = 'vis-btn edit-fiber-btn';
        editButton.title = isAdmin ? 'Edytuj parametry' : 'Zmień grubość';
        editButton.innerHTML = isAdmin
            ? '<i class="fa-solid fa-pen" aria-hidden="true"></i>'
            : '<i class="fa-solid fa-sliders" aria-hidden="true"></i>';
        actions.appendChild(editButton);

        item.append(colorSwatch, label, meta, actions);

        visibilityButton.addEventListener('click', e => {
            e.stopPropagation();
            toggleFiberVisibility(data.id);
        });
        editButton.addEventListener('click', e => {
            e.stopPropagation();
            if (activeMode !== null) exitMode();
            openFiberDialog(data.id);
        });
        item.addEventListener('click', () => {
            const pts = parsePoints(data.pathJson);
            if (pts.length) map.fitBounds(L.latLngBounds(pts), { padding: [50, 50], maxZoom: 18 });
            highlightFiber(data.id);
            if (activeMode === 'select-fiber') handleFiberSelected(data.id);
        });
        list.appendChild(item);
    });
}

function highlightFiber(id) {
    document.querySelectorAll('#fibers-list .element-item').forEach(el => el.classList.remove('highlighted'));
    const el = document.querySelector(`#fibers-list .element-item[data-id="${id}"]`);
    if (el) el.classList.add('highlighted');
}

function toggleFiberVisibility(id) {
    const fb = fibers[id];
    if (!fb) return;
    const previousVisible = fb.visible;
    fb.visible = !fb.visible;
    fb.data.isVisible = fb.visible;
    if (fb.polyline) fb.polyline.setStyle({ opacity: fb.visible ? 0.95 : 0.18 });
    renderFibersList();
    if (isAdmin) persistFiberVisibility(id, previousVisible);
}

function showAllFibers() {
    Object.keys(fibers).forEach(id => {
        const fb = fibers[id];
        const previousVisible = fb.visible;
        fb.visible = true;
        fb.data.isVisible = true;
        if (fb.polyline) fb.polyline.setStyle({ opacity: 0.95 });
        if (isAdmin && !previousVisible) persistFiberVisibility(id, previousVisible);
    });
    renderFibersList();
}

function hideAllFibers() {
    Object.keys(fibers).forEach(id => {
        const fb = fibers[id];
        const previousVisible = fb.visible;
        fb.visible = false;
        fb.data.isVisible = false;
        if (fb.polyline) fb.polyline.setStyle({ opacity: 0.18 });
        if (isAdmin && previousVisible) persistFiberVisibility(id, previousVisible);
    });
    renderFibersList();
}

async function persistFiberVisibility(id, previousVisible) {
    const fb = fibers[id];
    if (!fb) return;
    try {
        const response = await apiFetch(`/api/map/fibers/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(buildFiberPayload(fb.data))
        });
        await ensureResponseOk(response, 'Aktualizacja widoczności światłowodu');
        fb.data = await response.json();
    } catch (error) {
        console.error('Nie udało się zapisać widoczności światłowodu:', error);
        fb.visible = previousVisible;
        fb.data.isVisible = previousVisible;
        if (fb.polyline) fb.polyline.setStyle({ opacity: previousVisible ? 0.95 : 0.18 });
        renderFibersList();
        setStatus('Nie udało się zapisać widoczności światłowodu', 3000, 'error');
    }
}

function getActiveDrawStyle() {
    if (activeMode === 'append-fiber' && activeFiberId && fibers[activeFiberId]) {
        const fb = fibers[activeFiberId].data;
        return {
            color: /^#[0-9a-fA-F]{6}$/.test(fb.color) ? fb.color : '#f59e0b',
            thickness: normalizeFiberThickness(fb.thickness)
        };
    }
    const colorInput = document.getElementById('fiber-draw-color').value;
    const thicknessInput = document.getElementById('fiber-draw-thickness').value;
    return {
        color: /^#[0-9a-fA-F]{6}$/.test(colorInput) ? colorInput : '#2563eb',
        thickness: normalizeFiberThickness(thicknessInput)
    };
}

function syncFiberDrawPreview() {
    const { color, thickness } = getActiveDrawStyle();
    const weight = getFiberStrokeWeight(thickness);

    if (fiberDrawPoints.length > 1) {
        if (fiberDrawLine) {
            fiberDrawLine.setLatLngs(fiberDrawPoints);
            fiberDrawLine.setStyle({ color, weight });
        } else {
            fiberDrawLine = L.polyline(fiberDrawPoints, {
                color,
                weight,
                dashArray: '8,6',
                lineCap: 'round',
                interactive: false,
                renderer: canvasRenderer
            }).addTo(map);
        }
    } else if (fiberDrawLine) {
        map.removeLayer(fiberDrawLine);
        fiberDrawLine = null;
    }

    fiberDrawPointMarkers.forEach(marker => map.removeLayer(marker));
    fiberDrawPointMarkers = [];
    const startIdx = activeMode === 'append-fiber' ? 1 : 0;
    for (let i = startIdx; i < fiberDrawPoints.length; i++) {
        const dot = L.circleMarker(fiberDrawPoints[i], {
            pane: 'fiberEditPane',
            radius: i === fiberDrawPoints.length - 1 ? 6 : 4.5,
            color: '#ffffff',
            fillColor: color,
            fillOpacity: 1,
            weight: 2,
            interactive: false
        }).addTo(map);
        fiberDrawPointMarkers.push(dot);
    }

    if (fiberDrawPoints.length === 0 && fiberRubberLine) {
        map.removeLayer(fiberRubberLine);
        fiberRubberLine = null;
    }
}

function updateRubberBand(latlng) {
    if ((activeMode !== 'draw-fiber' && activeMode !== 'append-fiber') || !fiberDrawPoints.length) return;
    const last = fiberDrawPoints[fiberDrawPoints.length - 1];
    const { color, thickness } = getActiveDrawStyle();
    const segment = [last, [latlng.lat, latlng.lng]];
    if (fiberRubberLine) {
        fiberRubberLine.setLatLngs(segment);
        fiberRubberLine.setStyle({ color, weight: Math.max(2, getFiberStrokeWeight(thickness) * 0.85) });
    } else {
        fiberRubberLine = L.polyline(segment, {
            color,
            weight: Math.max(2, getFiberStrokeWeight(thickness) * 0.85),
            opacity: 0.55,
            dashArray: '4,8',
            interactive: false,
            renderer: canvasRenderer
        }).addTo(map);
    }
}

function undoLastDrawPoint() {
    if (isSavingFiber) return;
    if (activeMode === 'draw-fiber' && fiberDrawPoints.length > 0) {
        fiberDrawPoints.pop();
        syncFiberDrawPreview();
        updateFiberDrawingControls();
    } else if (activeMode === 'append-fiber' && fiberDrawPoints.length > fiberAppendOriginalPointCount) {
        fiberDrawPoints.pop();
        syncFiberDrawPreview();
        updateFiberDrawingControls();
    }
}

function handleAddFiber() {
    if (!isAdmin) return;
    if (activeMode === 'draw-fiber') {
        exitMode(true);
        return;
    }
    exitMode();
    map.closePopup();
    activeMode = 'draw-fiber';
    fiberDrawPoints = [];
    map.doubleClickZoom.disable();
    setCursor('crosshair');
    document.getElementById('fiber-draw-name').value = '';
    document.getElementById('btn-add-fiber').classList.add('active');
    updateFiberDrawingControls();
}

function addDrawPoint(latlng) {
    if (isSavingFiber) return;
    const previous = fiberDrawPoints[fiberDrawPoints.length - 1];
    if (previous && map.distance(L.latLng(previous), latlng) < 0.2) return;
    fiberDrawPoints.push([latlng.lat, latlng.lng]);
    syncFiberDrawPreview();
    updateFiberDrawingControls();
}

function appendRoutePoint(latlng) {
    if (isSavingFiber) return;
    const previous = fiberDrawPoints[fiberDrawPoints.length - 1];
    if (previous && map.distance(L.latLng(previous), latlng) < 0.2) return;
    fiberDrawPoints.push([latlng.lat, latlng.lng]);
    syncFiberDrawPreview();
    updateFiberDrawingControls();
}

async function finishFiberDrawing() {
    if (isSavingFiber) return;
    if (!isValidProjectId(projectId)) {
        setStatus('Projekt jest jeszcze ładowany. Spróbuj ponownie za chwilę.', 3000, 'warning');
        return;
    }
    if (fiberDrawPoints.length < 2) {
        setStatus('Dodaj co najmniej 2 punkty przed zapisaniem światłowodu.', 3000, 'warning');
        return;
    }

    const nameInput = document.getElementById('fiber-draw-name');
    const name = nameInput.value.trim();
    if (!name) {
        const sidebar = document.getElementById('sidebar');
        if (sidebar.classList.contains('collapsed')) {
            sidebar.classList.remove('collapsed');
            setTimeout(() => map.invalidateSize(), 260);
        }
        setStatus('Wpisz nazwę światłowodu w panelu bocznym, aby go zapisać.', 3500, 'warning');
        nameInput.focus();
        return;
    }

    const { color, thickness } = getActiveDrawStyle();
    const payload = {
        projectId: Number(projectId),
        name,
        pathJson: JSON.stringify(fiberDrawPoints.map(point => [...point])),
        color,
        thickness,
        isVisible: true
    };

    try {
        isSavingFiber = true;
        updateFiberDrawingControls();
        const res = await apiFetch('/api/map/fibers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        await ensureResponseOk(res, 'Zapis światłowodu');
        const saved = await res.json();
        isSavingFiber = false;
        exitMode();
        addFiberToMap(saved);
        setStatus('Światłowód został zapisany', 2500, 'success');
    } catch (error) {
        console.error('Błąd zapisu światłowodu:', error);
        setStatus(`Nie udało się zapisać światłowodu: ${error.message}`, 4500, 'error');
        isSavingFiber = false;
        updateFiberDrawingControls();
    }
}

function enterSelectFiberMode(intent, buttonId) {
    if (!isAdmin) return;
    if (activeMode === 'select-fiber' && selectFiberIntent === intent) {
        exitMode(true);
        return;
    }
    exitMode();
    map.closePopup();
    activeMode = 'select-fiber';
    selectFiberIntent = intent;
    document.getElementById(buttonId).classList.add('active');
    updateActiveModeBanner();
}

function handleAppendFromEnd() {
    enterSelectFiberMode('append', 'btn-append-fiber');
}

function enableFiberEndPointsSelection(id) {
    activeFiberId = id;
    const fb = fibers[id];
    if (!fb) {
        exitMode();
        setStatus('Nie znaleziono światłowodu', 3000, 'error');
        return;
    }
    const pts = parsePoints(fb.data.pathJson);
    if (pts.length < 2) {
        exitMode();
        setStatus('Nie można edytować światłowodu bez poprawnych punktów', 3000, 'error');
        return;
    }

    activeMode = 'select-fiber-end';
    clearFiberAppendEndpointMarkers();
    highlightFiber(id);

    const bounds = L.latLngBounds(pts);
    if (!map.getBounds().intersects(bounds)) {
        map.fitBounds(bounds, { padding: [60, 60], maxZoom: 18 });
    }

    [
        { point: pts[0], isStart: true, label: 'Początek trasy — kliknij, aby przedłużyć' },
        { point: pts[pts.length - 1], isStart: false, label: 'Koniec trasy — kliknij, aby przedłużyć' }
    ].forEach(({ point, isStart, label }) => {
        const marker = L.circleMarker(point, {
            pane: 'fiberEditPane',
            radius: 12,
            color: '#ffffff',
            fillColor: '#f97316',
            fillOpacity: 1,
            weight: 3.5,
            bubblingMouseEvents: false
        }).addTo(map);
        marker.bindTooltip(label, { direction: 'top', offset: [0, -10] });
        marker.on('mouseover', () => marker.setStyle({ radius: 14, fillColor: '#fb923c' }));
        marker.on('mouseout', () => marker.setStyle({ radius: 12, fillColor: '#f97316' }));
        marker.on('click', event => {
            L.DomEvent.stop(event);
            startAppendingFiber(id, isStart);
        });
        fiberAppendEndpointMarkers.push(marker);
    });

    updateActiveModeBanner();
}

function clearFiberAppendEndpointMarkers() {
    fiberAppendEndpointMarkers.forEach(marker => map.removeLayer(marker));
    fiberAppendEndpointMarkers = [];
}

function startAppendingFiber(id, appendFromStart) {
    const fb = fibers[id];
    if (!fb) {
        exitMode();
        setStatus('Nie znaleziono światłowodu', 3000, 'error');
        return;
    }
    const points = parsePoints(fb.data.pathJson);
    if (points.length < 2) {
        exitMode();
        setStatus('Nie można edytować światłowodu bez poprawnych punktów', 3000, 'error');
        return;
    }

    clearFiberAppendEndpointMarkers();
    clearFiberDrawArtifacts();
    activeFiberId = id;
    activeMode = 'append-fiber';
    fiberAppendFromStart = appendFromStart;
    const endpoint = appendFromStart ? points[0] : points[points.length - 1];
    fiberAppendOriginalPointCount = 1;
    fiberDrawPoints = [[...endpoint]];
    map.doubleClickZoom.disable();
    setCursor('crosshair');
    updateFiberDrawingControls();
}

async function finishAppendFiber() {
    if (isSavingFiber || !activeFiberId) return;
    const fiberId = activeFiberId;
    const fb = fibers[fiberId];
    if (!fb || fiberDrawPoints.length <= 1) {
        setStatus('Dodaj co najmniej 1 nowy punkt przed zapisaniem zmian.', 3000, 'warning');
        return;
    }
    const previousData = { ...fb.data };
    const originalPoints = parsePoints(previousData.pathJson);
    const addedPoints = fiberDrawPoints.slice(1);
    const updatedPoints = fiberAppendFromStart
        ? [...addedPoints].reverse().concat(originalPoints)
        : originalPoints.concat(addedPoints);

    const payload = buildFiberPayload({
        ...fb.data,
        pathJson: JSON.stringify(updatedPoints)
    });

    try {
        isSavingFiber = true;
        updateFiberDrawingControls();
        const res = await apiFetch(`/api/map/fibers/${fiberId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        await ensureResponseOk(res, 'Przedłużanie światłowodu');
        const updated = await res.json();
        pushUndo(fiberId, originalPoints);
        fb.data = updated;
        refreshFiberPolyline(fiberId);
        isSavingFiber = false;
        exitMode();
        setStatus('Trasa światłowodu została przedłużona', 2500, 'success');
    } catch (error) {
        fb.data = previousData;
        refreshFiberPolyline(fiberId);
        console.error('Błąd przedłużania światłowodu:', error);
        isSavingFiber = false;
        updateFiberDrawingControls();
        setStatus('Błąd zapisu. Dorysowana trasa pozostała — spróbuj ponownie.', 4500, 'error');
    }
}

function handleFiberSelected(id) {
    if (activeMode !== 'select-fiber') return;
    const intent = selectFiberIntent;
    if (intent === 'append') {
        enableFiberEndPointsSelection(id);
    } else if (intent === 'vertex-delete') {
        enableVertexDeletion(id);
    } else if (intent === 'edit') {
        exitMode();
        openFiberDialog(id);
    }
}

async function undoLastFiberChange(preferredId = null) {
    if (isUndoingFiber) return;
    let entryIndex = -1;
    if (preferredId) {
        for (let i = fiberUndoHistory.length - 1; i >= 0; i--) {
            if (fiberUndoHistory[i].fiberId === preferredId) {
                entryIndex = i;
                break;
            }
        }
    }
    if (entryIndex === -1 && fiberUndoHistory.length > 0) {
        entryIndex = fiberUndoHistory.length - 1;
    }
    if (entryIndex === -1) {
        setStatus('Brak zmian światłowodów do cofnięcia', 2200, 'info');
        return;
    }

    const entry = fiberUndoHistory[entryIndex];
    const fb = fibers[entry.fiberId];
    if (!fb) {
        fiberUndoHistory.splice(entryIndex, 1);
        updateFiberToolStates();
        return;
    }

    const previousPathJson = fb.data.pathJson;
    const restoredPathJson = JSON.stringify(entry.points);
    const payload = buildFiberPayload({ ...fb.data, pathJson: restoredPathJson });

    isUndoingFiber = true;
    updateFiberToolStates();
    if (activeMode === 'vertex-delete') updateActiveModeBanner();

    try {
        const res = await apiFetch(`/api/map/fibers/${entry.fiberId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        await ensureResponseOk(res, 'Cofanie zmiany światłowodu');
        fb.data = await res.json();
        fiberUndoHistory.splice(entryIndex, 1);
        refreshFiberPolyline(entry.fiberId);
        if (activeMode === 'vertex-delete' && activeFiberId === entry.fiberId) {
            renderVertexMarkers(entry.fiberId);
        }
        setStatus(`Cofnięto zmianę trasy „${fb.data.name || entry.fiberId}”`, 2500, 'success');
    } catch (error) {
        fb.data.pathJson = previousPathJson;
        console.error('Błąd cofania zmiany światłowodu:', error);
        setStatus('Nie udało się cofnąć zmiany światłowodu', 3500, 'error');
    } finally {
        isUndoingFiber = false;
        updateFiberToolStates();
        if (activeMode === 'vertex-delete') updateActiveModeBanner();
    }
}

function handleEnableVertexDeletion() {
    enterSelectFiberMode('vertex-delete', 'btn-vertex-delete');
}

function renderVertexMarkers(id) {
    clearVertexMarkers();
    const fb = fibers[id];
    if (!fb) return;
    const pts = parsePoints(fb.data.pathJson);
    pts.forEach((pt, idx) => {
        const circle = L.circleMarker(pt, {
            pane: 'fiberEditPane',
            radius: 8,
            color: '#ffffff',
            fillColor: '#ef4444',
            fillOpacity: 0.95,
            weight: 2.5,
            bubblingMouseEvents: false
        }).addTo(map);
        circle.bindTooltip(`Wierzchołek #${idx + 1} — kliknij, aby usunąć`, { direction: 'top', offset: [0, -8] });
        circle.on('mouseover', () => circle.setStyle({ radius: 10, fillColor: '#dc2626' }));
        circle.on('mouseout', () => circle.setStyle({ radius: 8, fillColor: '#ef4444' }));
        circle.on('click', event => {
            L.DomEvent.stop(event);
            removeFiberVertex(id, idx);
        });
        vertexMarkers.push(circle);
    });
    updateActiveModeBanner();
}

function enableVertexDeletion(id) {
    activeFiberId = id;
    activeMode = 'vertex-delete';
    const fb = fibers[id];
    if (!fb) {
        exitMode();
        setStatus('Nie znaleziono światłowodu', 3000, 'error');
        return;
    }
    const pts = parsePoints(fb.data.pathJson);
    if (pts.length < 2) {
        exitMode();
        setStatus('Nie można edytować światłowodu bez poprawnych punktów', 3000, 'error');
        return;
    }

    highlightFiber(id);
    renderVertexMarkers(id);
}

async function removeFiberVertex(fiberId, vertexIndex) {
    if (isUpdatingVertex) return;
    const fb = fibers[fiberId];
    if (!fb) return;
    const originalPoints = parsePoints(fb.data.pathJson);
    if (originalPoints.length <= 2) {
        setStatus('Światłowód musi mieć co najmniej 2 punkty.', 2500, 'warning');
        return;
    }

    const updatedPoints = originalPoints.filter((_, idx) => idx !== vertexIndex);
    const payload = buildFiberPayload({
        ...fb.data,
        pathJson: JSON.stringify(updatedPoints)
    });

    isUpdatingVertex = true;
    try {
        const res = await apiFetch(`/api/map/fibers/${fiberId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        await ensureResponseOk(res, 'Usuwanie wierzchołka');
        fb.data = await res.json();
        pushUndo(fiberId, originalPoints);
        refreshFiberPolyline(fiberId);
        renderVertexMarkers(fiberId);
        setStatus('Wierzchołek usunięty', 1800, 'success');
    } catch (error) {
        console.error('Błąd usuwania wierzchołka:', error);
        setStatus('Nie udało się usunąć wierzchołka', 3500, 'error');
    } finally {
        isUpdatingVertex = false;
    }
}

function clearVertexMarkers() {
    vertexMarkers.forEach(marker => map.removeLayer(marker));
    vertexMarkers = [];
}

function updateFiberThicknessPreview() {
    const color = document.getElementById('fiber-color').value.trim();
    const thickness = normalizeFiberThickness(document.getElementById('fiber-thickness').value);
    document.getElementById('fiber-thickness-value').textContent = `${thickness} px`;
    const previewLine = document.getElementById('fiber-thickness-line');
    previewLine.style.height = `${thickness}px`;
    previewLine.style.backgroundColor = /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#2563eb';
}

function openFiberDialog(id) {
    const fb = fibers[id];
    if (!fb) {
        setStatus('Nie znaleziono światłowodu', 3000, 'error');
        return;
    }
    map.closePopup();
    editingFiberId = id;
    const nameIn = document.getElementById('fiber-name');
    const colorIn = document.getElementById('fiber-color');
    const pickerIn = document.getElementById('fiber-color-picker');
    const thicknessIn = document.getElementById('fiber-thickness');
    const swatches = document.getElementById('fiber-color-swatches');
    const delBtn = document.getElementById('fiber-delete-btn');
    const saveBtn = document.getElementById('fiber-save-btn');
    const title = document.getElementById('fiber-dialog-title');

    nameIn.value = fb.data.name || '';
    const color = /^#[0-9a-fA-F]{6}$/.test(fb.data.color) ? fb.data.color : '#2563eb';
    colorIn.value = color;
    pickerIn.value = color;
    thicknessIn.value = String(normalizeFiberThickness(fb.data.thickness));

    const thicknessOnly = !isAdmin;
    title.textContent = thicknessOnly ? 'Grubość światłowodu' : 'Edytuj światłowód';
    nameIn.disabled = thicknessOnly;
    colorIn.disabled = thicknessOnly;
    pickerIn.disabled = thicknessOnly;
    swatches.classList.toggle('hidden', thicknessOnly);
    delBtn.classList.toggle('hidden', thicknessOnly);
    delBtn.disabled = false;
    saveBtn.disabled = false;
    saveBtn.innerHTML = thicknessOnly
        ? '<i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> Zapisz grubość'
        : '<i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> Zapisz';

    updateFiberThicknessPreview();
    document.getElementById('fiber-dialog').classList.remove('hidden');
}

function closeFiberDialog() {
    document.getElementById('fiber-dialog').classList.add('hidden');
    editingFiberId = null;
}

async function editFiberData() {
    if (!editingFiberId || isSavingFiber) return;
    const fiberId = editingFiberId;
    const fb = fibers[fiberId];
    if (!fb) return;

    const thickness = normalizeFiberThickness(document.getElementById('fiber-thickness').value);
    const saveBtn = document.getElementById('fiber-save-btn');

    if (!isAdmin) {
        isSavingFiber = true;
        saveBtn.disabled = true;
        try {
            await persistFiberThickness(fiberId, thickness);
            renderFibersList();
            closeFiberDialog();
        } finally {
            isSavingFiber = false;
            saveBtn.disabled = false;
        }
        return;
    }

    const name = document.getElementById('fiber-name').value.trim();
    const color = document.getElementById('fiber-color').value.trim() || '#2563eb';
    if (!name || !/^#[0-9a-fA-F]{6}$/.test(color)) {
        setStatus('Podaj nazwę oraz prawidłowy kolor HEX (np. #2563eb).', 3500, 'warning');
        return;
    }

    const previousData = { ...fb.data };
    const payload = buildFiberPayload({ ...fb.data, name, color, thickness });

    isSavingFiber = true;
    saveBtn.disabled = true;
    try {
        const res = await apiFetch(`/api/map/fibers/${fiberId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        await ensureResponseOk(res, 'Aktualizacja światłowodu');
        fb.data = await res.json();
        refreshFiberPolyline(fiberId, true);
        renderFibersList();
        closeFiberDialog();
        setStatus('Parametry światłowodu zapisane', 2500, 'success');
    } catch (error) {
        fb.data = previousData;
        refreshFiberPolyline(fiberId, true);
        renderFibersList();
        console.error('Błąd aktualizacji światłowodu:', error);
        setStatus('Nie udało się zapisać parametrów światłowodu', 3500, 'error');
    } finally {
        isSavingFiber = false;
        saveBtn.disabled = false;
    }
}

async function deleteFiber(id) {
    if (!isAdmin || isSavingFiber) return;
    const fiber = fibers[id];
    if (!fiber || !confirm(`Czy na pewno usunąć światłowód „${fiber.data.name || id}”?`)) return;

    const delBtn = document.getElementById('fiber-delete-btn');
    isSavingFiber = true;
    delBtn.disabled = true;
    try {
        const response = await apiFetch(`/api/map/fibers/${id}`, { method: 'DELETE' });
        await ensureResponseOk(response, 'Usuwanie światłowodu');
        if (fiber.polyline) map.removeLayer(fiber.polyline);
        delete fibers[id];
        fiberUndoHistory = fiberUndoHistory.filter(entry => entry.fiberId !== id);
        closeFiberDialog();
        renderFibersList();
        updateFiberToolStates();
        setStatus('Światłowód został usunięty', 2500, 'success');
    } catch (error) {
        console.error(error);
        setStatus('Nie udało się usunąć światłowodu', 3500, 'error');
    } finally {
        isSavingFiber = false;
        delBtn.disabled = false;
    }
}

function updateFiberToolStates() {
    if (!isAdmin) return;
    const hasFibers = Object.keys(fibers).length > 0;
    const hasUndo = fiberUndoHistory.some(entry => Boolean(fibers[entry.fiberId]));
    document.getElementById('btn-append-fiber').disabled = !hasFibers;
    document.getElementById('btn-vertex-delete').disabled = !hasFibers;
    document.getElementById('btn-edit-fiber').disabled = !hasFibers;
    document.getElementById('btn-undo-fiber').disabled = !hasUndo || isUndoingFiber;
}

map.on('click', event => {
    if (activeMode === 'add-camera') {
        const latlng = event.latlng;
        exitMode();
        openDeviceDetailsDialog('add', 'camera', latlng, null);
    } else if (activeMode === 'add-radio') {
        const latlng = event.latlng;
        exitMode();
        openDeviceDetailsDialog('add', 'radio', latlng, null);
    } else if (activeMode === 'draw-fiber') {
        addDrawPoint(event.latlng);
    } else if (activeMode === 'append-fiber') {
        appendRoutePoint(event.latlng);
    }
});

map.on('mousemove', event => {
    if (activeMode === 'draw-fiber' || activeMode === 'append-fiber') {
        updateRubberBand(event.latlng);
    }
});

map.on('dblclick', event => {
    if (activeMode === 'draw-fiber') {
        L.DomEvent.stop(event);
        if (fiberDrawPoints.length >= 2) finishFiberDrawing();
    } else if (activeMode === 'append-fiber') {
        L.DomEvent.stop(event);
        if (fiberDrawPoints.length > fiberAppendOriginalPointCount) finishAppendFiber();
    }
});

document.addEventListener('keydown', event => {
    if (window.isAppTutorialOpen && window.isAppTutorialOpen()) return;

    const lightbox = document.getElementById('photo-lightbox');
    if (!lightbox.classList.contains('hidden')) {
        if (event.key === 'Escape') {
            closePhotoLightbox();
        } else if (event.key === 'ArrowLeft' && devicePhotos.length > 1) {
            event.preventDefault();
            lightboxIndex--;
            renderLightboxImage();
        } else if (event.key === 'ArrowRight' && devicePhotos.length > 1) {
            event.preventDefault();
            lightboxIndex++;
            renderLightboxImage();
        }
        return;
    }

    const cameraDialog = document.getElementById('camera-dialog');
    if (!cameraDialog.classList.contains('hidden')) {
        if (event.key === 'Escape') {
            closeCameraDialog();
        }
        return;
    }

    const fiberDialog = document.getElementById('fiber-dialog');
    if (!fiberDialog.classList.contains('hidden')) {
        if (event.key === 'Escape') {
            closeFiberDialog();
        }
        return;
    }

    const activeTag = document.activeElement?.tagName;
    const isTyping = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !isTyping) {
        if (activeMode === 'draw-fiber' || activeMode === 'append-fiber') {
            event.preventDefault();
            undoLastDrawPoint();
            return;
        }
        if (isAdmin && fiberUndoHistory.length > 0) {
            event.preventDefault();
            undoLastFiberChange(activeFiberId);
            return;
        }
    }

    if (event.key === 'Escape') {
        if (activeDeviceMove) {
            cancelDeviceMove(true, true);
        } else if (activeMode !== null) {
            exitMode(true);
        }
    }
});

const sidebarEl = document.getElementById('sidebar');
document.getElementById('sidebar-toggle').addEventListener('click', () => {
    sidebarEl.classList.toggle('collapsed');
    setTimeout(() => map.invalidateSize(), 280);
});
sidebarEl.addEventListener('transitionend', event => {
    if (event.propertyName === 'width') map.invalidateSize();
});

document.getElementById('refresh-btn').addEventListener('click', () => {
    if (activeMode !== null) exitMode();
    reloadMapData(true);
});

document.getElementById('mode-banner-cancel').addEventListener('click', () => {
    if (activeDeviceMove) cancelDeviceMove(true, true);
    else exitMode(true);
});

function activateSidebarTab(tabId) {
    document.querySelectorAll('.tab-btn').forEach(btn => {
        const active = btn.dataset.tab === tabId;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.tab-panel').forEach(panel => {
        panel.classList.toggle('active', panel.id === tabId);
    });
}

document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => activateSidebarTab(btn.dataset.tab));
});

document.getElementById('cameras-search').addEventListener('input', event => {
    searchFilters.camera = event.target.value;
    renderCamerasList();
});
document.getElementById('radios-search').addEventListener('input', event => {
    searchFilters.radio = event.target.value;
    renderRadiosList();
});
document.getElementById('fibers-search').addEventListener('input', event => {
    searchFilters.fiber = event.target.value;
    renderFibersList();
});

document.getElementById('btn-add-camera').addEventListener('click', () => handleAddDevice('camera'));
document.getElementById('btn-add-radio').addEventListener('click', () => handleAddDevice('radio'));
document.getElementById('show-all-cameras').addEventListener('click', () => setAllDevicesVisible('camera', true));
document.getElementById('hide-all-cameras').addEventListener('click', () => setAllDevicesVisible('camera', false));
document.getElementById('show-all-radios').addEventListener('click', () => setAllDevicesVisible('radio', true));
document.getElementById('hide-all-radios').addEventListener('click', () => setAllDevicesVisible('radio', false));

document.getElementById('close-camera-dialog').addEventListener('click', () => closeCameraDialog());
document.getElementById('close-camera-dialog-2').addEventListener('click', () => closeCameraDialog());
document.getElementById('camera-dialog').addEventListener('click', event => {
    if (event.target === event.currentTarget) closeCameraDialog();
});
document.getElementById('cam-save-btn').addEventListener('click', saveCameraDialog);
document.getElementById('cam-delete-btn').addEventListener('click', () => deleteDevice(dialogDeviceType, editingDeviceId));
document.getElementById('move-device-btn').addEventListener('click', startDeviceMove);

document.getElementById('photo-lightbox-close').addEventListener('click', closePhotoLightbox);
document.getElementById('photo-lightbox-prev').addEventListener('click', event => {
    event.stopPropagation();
    lightboxIndex--;
    renderLightboxImage();
});
document.getElementById('photo-lightbox-next').addEventListener('click', event => {
    event.stopPropagation();
    lightboxIndex++;
    renderLightboxImage();
});
document.getElementById('photo-lightbox').addEventListener('click', event => {
    if (event.target === event.currentTarget) closePhotoLightbox();
});

document.getElementById('device-size').addEventListener('input', event => {
    const newSize = normalizeDeviceIconSize(event.target.value);
    updateDeviceSizePreview(dialogDeviceType, newSize);
    if (cameraDialogMode === 'edit' && editingDeviceId !== null) {
        const collection = dialogDeviceType === 'radio' ? radios : cameras;
        const device = collection[editingDeviceId];
        if (device) {
            device.marker.setIcon(createDeviceIcon(dialogDeviceType, device.visible, newSize));
            device.renderedIconSize = getDeviceIconSize(newSize);
        }
    }
});

function readImageAsDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error(`Nie udało się odczytać pliku „${file.name}”.`));
        reader.readAsDataURL(file);
    });
}

document.getElementById('cam-photo-input').addEventListener('change', async event => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (!files.length) return;
    if (devicePhotos.length + files.length > MAX_DEVICE_PHOTOS) {
        setStatus(`Urządzenie może mieć maksymalnie ${MAX_DEVICE_PHOTOS} zdjęć.`, 4000, 'warning');
        return;
    }
    if (files.some(file => !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
        file.size > 5 * 1024 * 1024)) {
        setStatus('Wybierz pliki PNG, JPEG lub WebP o rozmiarze do 5 MB każdy.', 4000, 'warning');
        return;
    }
    try {
        devicePhotos.push(...await Promise.all(files.map(readImageAsDataUrl)));
        renderDevicePhotos();
    } catch (error) {
        console.error('Nie udało się wczytać zdjęć:', error);
        setStatus(error.message, 4000, 'error');
    }
});

document.getElementById('cam-photo-clear').addEventListener('click', () => {
    devicePhotos = [];
    renderDevicePhotos();
    document.getElementById('cam-photo-input').value = '';
});

document.getElementById('btn-add-fiber').addEventListener('click', handleAddFiber);
document.getElementById('btn-append-fiber').addEventListener('click', handleAppendFromEnd);
document.getElementById('btn-undo-draw-point').addEventListener('click', undoLastDrawPoint);
document.getElementById('btn-finish-fiber-drawing').addEventListener('click', () => {
    if (activeMode === 'draw-fiber') finishFiberDrawing();
    else if (activeMode === 'append-fiber') finishAppendFiber();
});
document.getElementById('btn-cancel-fiber-drawing').addEventListener('click', () => exitMode(true));
document.getElementById('fiber-draw-name').addEventListener('keydown', event => {
    if (event.key === 'Enter') {
        event.preventDefault();
        finishFiberDrawing();
    }
});
document.getElementById('fiber-draw-color').addEventListener('input', syncFiberDrawPreview);
document.getElementById('fiber-draw-thickness').addEventListener('input', event => {
    document.getElementById('fiber-draw-thickness-value').textContent = `${normalizeFiberThickness(event.target.value)} px`;
    syncFiberDrawPreview();
});

document.getElementById('btn-vertex-delete').addEventListener('click', handleEnableVertexDeletion);
document.getElementById('btn-undo-fiber').addEventListener('click', () => undoLastFiberChange(activeFiberId));
document.getElementById('btn-edit-fiber').addEventListener('click', () => enterSelectFiberMode('edit', 'btn-edit-fiber'));

document.getElementById('show-all-fibers').addEventListener('click', showAllFibers);
document.getElementById('hide-all-fibers').addEventListener('click', hideAllFibers);

document.getElementById('close-fiber-dialog').addEventListener('click', closeFiberDialog);
document.getElementById('close-fiber-dialog-2').addEventListener('click', closeFiberDialog);
document.getElementById('fiber-dialog').addEventListener('click', event => {
    if (event.target === event.currentTarget) closeFiberDialog();
});
document.getElementById('fiber-save-btn').addEventListener('click', editFiberData);
document.getElementById('fiber-delete-btn').addEventListener('click', () => deleteFiber(editingFiberId));

document.getElementById('fiber-color-picker').addEventListener('input', e => {
    document.getElementById('fiber-color').value = e.target.value;
    updateFiberThicknessPreview();
});
document.getElementById('fiber-color').addEventListener('input', e => {
    const hex = e.target.value.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(hex)) {
        document.getElementById('fiber-color-picker').value = hex;
    }
    updateFiberThicknessPreview();
});
document.getElementById('fiber-thickness').addEventListener('input', updateFiberThicknessPreview);
document.querySelectorAll('#fiber-color-swatches .color-swatch').forEach(swatch => {
    swatch.addEventListener('click', () => {
        const hex = swatch.dataset.color;
        document.getElementById('fiber-color').value = hex;
        document.getElementById('fiber-color-picker').value = hex;
        updateFiberThicknessPreview();
    });
});

window.opoleMapTutorialBridge = {
    openSidebarTab(tabId) {
        if (sidebarEl.classList.contains('collapsed')) {
            sidebarEl.classList.remove('collapsed');
            setTimeout(() => map.invalidateSize(), 260);
        }
        if (tabId) activateSidebarTab(tabId);
    }
};

window.syncElements = function (type, dataArray) {
    if (!Array.isArray(dataArray)) return;
    if (type === 'cameras') {
        dataArray.forEach(c => {
            if (!c || c.id === null || c.id === undefined) return;
            const existing = cameras[c.id];
            const data = existing ? { ...existing.data, ...c } : { ...c };
            const coordinates = getCameraCoordinates(data);
            if (!coordinates) return;
            data.lat = coordinates.lat;
            data.lng = coordinates.lng;
            data.iconSize = normalizeDeviceIconSize(data.iconSize);
            if (existing) {
                existing.data = data;
                existing.visible = data.isVisible !== false;
                existing.marker.setLatLng([coordinates.lat, coordinates.lng]);
                existing.marker.setIcon(createDeviceIcon('camera', existing.visible, data.iconSize));
                existing.renderedIconSize = getDeviceIconSize(data.iconSize);
            } else {
                addCameraToMap(data, false);
            }
        });
        renderCamerasList();
    } else if (type === 'radios') {
        dataArray.forEach(radio => {
            if (!radio || radio.id === null || radio.id === undefined) return;
            const existing = radios[radio.id];
            const data = existing ? { ...existing.data, ...radio } : { ...radio };
            const coordinates = getCameraCoordinates(data);
            if (!coordinates) return;
            data.lat = coordinates.lat;
            data.lng = coordinates.lng;
            data.iconSize = normalizeDeviceIconSize(data.iconSize);
            if (existing) {
                existing.data = data;
                existing.visible = data.isVisible !== false;
                existing.marker.setLatLng([coordinates.lat, coordinates.lng]);
                existing.marker.setIcon(createDeviceIcon('radio', existing.visible, data.iconSize));
                existing.renderedIconSize = getDeviceIconSize(data.iconSize);
            } else {
                addDeviceToMap('radio', data, false);
            }
        });
        renderRadiosList();
    } else if (type === 'fibers') {
        dataArray.forEach(f => {
            if (!f || f.id === null || f.id === undefined) return;
            const existing = fibers[f.id];
            const data = existing ? { ...existing.data, ...f } : { ...f };
            const points = parsePoints(data.pathJson);
            if (points.length < 2) return;
            data.pathJson = JSON.stringify(points);
            if (existing) {
                existing.data = data;
                existing.visible = data.isVisible !== false;
                refreshFiberPolyline(f.id, true);
            } else {
                addFiberToMap(data, false);
            }
        });
        renderFibersList();
        updateFiberToolStates();
    }
};

loadProjectDataFromDatabase();
updateFiberToolStates();
