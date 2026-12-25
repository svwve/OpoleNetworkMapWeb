window.apiFetch = async function (input, options = {}) {
    const response = await fetch(input, { ...options, credentials: 'same-origin' });
    const requestPath = new URL(input, window.location.href).pathname;
    if (response.status === 401 &&
        !['/api/auth/login', '/api/auth/register', '/api/auth/session'].includes(requestPath)) {
        localStorage.removeItem('username');
        localStorage.removeItem('role');
        window.location.replace('index.html');
    }
    return response;
};

async function readJsonSafely(response) {
    try {
        return await response.json();
    } catch {
        return {};
    }
}

function hydrateBackToMapLink() {
    const backLink = document.getElementById('back-to-map-link');
    const lastProjectId = sessionStorage.getItem('lastProjectId');
    if (backLink && lastProjectId && /^\d+$/.test(lastProjectId)) {
        backLink.href = `map.html?projectId=${encodeURIComponent(lastProjectId)}`;
        backLink.classList.remove('hidden');
    }
}

document.addEventListener('DOMContentLoaded', () => {
    hydrateBackToMapLink();

    const loginForm = document.getElementById('login-form');
    if (loginForm) {
        apiFetch('/api/auth/session')
            .then(readJsonSafely)
            .then(session => {
                if (session.success) {
                    localStorage.setItem('username', session.username);
                    localStorage.setItem('role', session.role);
                    window.location.replace('projects.html');
                } else {
                    localStorage.removeItem('username');
                    localStorage.removeItem('role');
                }
            })
            .catch(error => console.error('Nie udało się sprawdzić sesji:', error));

        loginForm.addEventListener('submit', async event => {
            event.preventDefault();
            const submitBtn = loginForm.querySelector('button[type="submit"]');
            const username = document.getElementById('username').value.trim();
            const password = document.getElementById('password').value;
            if (!username || !password) return;

            submitBtn.disabled = true;
            try {
                const res = await apiFetch('/api/auth/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username, password })
                });
                const data = await readJsonSafely(res);
                if (res.ok && data.success) {
                    localStorage.setItem('username', data.username);
                    localStorage.setItem('role', data.role);
                    window.location.replace('projects.html');
                } else {
                    showError(data.message || data.error || 'Nieprawidłowy login lub hasło.');
                }
            } catch {
                showError('Błąd połączenia z serwerem.');
            } finally {
                submitBtn.disabled = false;
            }
        });
    }

    const registerForm = document.getElementById('register-form');
    if (registerForm) {
        registerForm.addEventListener('submit', async event => {
            event.preventDefault();
            const submitBtn = registerForm.querySelector('button[type="submit"]');
            const username = document.getElementById('reg-username').value.trim();
            const password = document.getElementById('reg-password').value;
            const role = document.getElementById('reg-role').value;

            submitBtn.disabled = true;
            try {
                const res = await apiFetch('/api/auth/register', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username, password, role })
                });
                const data = await readJsonSafely(res);
                if (res.ok && data.success) {
                    setAuthView('login');
                    showSuccess(data.message || 'Konto oczekuje na zatwierdzenie administratora.');
                } else {
                    showError(data.message || data.error || 'Nie udało się utworzyć konta.');
                }
            } catch {
                showError('Błąd połączenia z serwerem.');
            } finally {
                submitBtn.disabled = false;
            }
        });
    }

    const showRegisterBtn = document.getElementById('show-register');
    const showLoginBtn = document.getElementById('show-login');
    if (showRegisterBtn && showLoginBtn) {
        showRegisterBtn.addEventListener('click', e => {
            e.preventDefault();
            setAuthView('register');
        });
        showLoginBtn.addEventListener('click', e => {
            e.preventDefault();
            setAuthView('login');
        });
    }

    const changePasswordForm = document.getElementById('change-password-form');
    if (changePasswordForm) {
        apiFetch('/api/auth/session')
            .then(readJsonSafely)
            .then(session => {
                if (!session.success) {
                    localStorage.removeItem('username');
                    localStorage.removeItem('role');
                    window.location.replace('index.html');
                    return;
                }
                localStorage.setItem('username', session.username);
                localStorage.setItem('role', session.role);
                const greeting = document.getElementById('user-greeting');
                if (greeting) {
                    greeting.innerHTML = `<i class="fa-solid fa-user" aria-hidden="true"></i> ${escapeHtml(session.username)}`;
                }
                document.querySelectorAll('.admin-only').forEach(el => {
                    el.classList.toggle('hidden', session.role !== 'ADMIN');
                });
            })
            .catch(() => window.location.replace('index.html'));

        changePasswordForm.addEventListener('submit', async event => {
            event.preventDefault();
            const error = document.getElementById('password-change-error');
            const success = document.getElementById('password-change-success');
            const submitBtn = document.getElementById('change-password-submit');
            error.classList.add('hidden');
            success.classList.add('hidden');

            const currentPassword = document.getElementById('current-password').value;
            const newPassword = document.getElementById('new-password').value;
            const confirmInput = document.getElementById('confirm-password');

            if (confirmInput && newPassword !== confirmInput.value) {
                error.textContent = 'Nowe hasło i potwierdzenie hasła nie są identyczne.';
                error.classList.remove('hidden');
                confirmInput.focus();
                return;
            }

            if (submitBtn) submitBtn.disabled = true;
            try {
                const response = await apiFetch('/api/auth/change-password', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ currentPassword, newPassword })
                });
                const result = await readJsonSafely(response);
                if (!response.ok || !result.success) {
                    throw new Error(result.message || result.error || `Nie udało się zmienić hasła (HTTP ${response.status}).`);
                }
                changePasswordForm.reset();
                success.textContent = result.message || 'Hasło zostało zmienione.';
                success.classList.remove('hidden');
            } catch (exception) {
                error.textContent = exception.message || 'Nie udało się zmienić hasła.';
                error.classList.remove('hidden');
            } finally {
                if (submitBtn) submitBtn.disabled = false;
            }
        });
    }

    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            logoutBtn.disabled = true;
            try {
                await apiFetch('/api/auth/logout', { method: 'POST' });
            } catch (error) {
                console.error('Błąd wylogowania:', error);
            }
            localStorage.removeItem('username');
            localStorage.removeItem('role');
            sessionStorage.removeItem('lastProjectId');
            window.location.href = 'index.html';
        });
    }

    const newProjectBtn = document.getElementById('new-project-btn');
    const newProjectForm = document.getElementById('new-project-form');
    const cancelProjectBtn = document.getElementById('cancel-project-btn');
    const saveProjectBtn = document.getElementById('save-project-btn');
    const projectNameInput = document.getElementById('project-name');

    if (newProjectBtn && newProjectForm) {
        const submitNewProject = async () => {
            const name = projectNameInput.value.trim();
            const feedback = document.getElementById('projects-feedback');
            if (feedback) feedback.classList.add('hidden');
            if (!name) {
                projectNameInput.focus();
                return;
            }

            saveProjectBtn.disabled = true;
            try {
                const res = await apiFetch('/api/projects', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name })
                });
                const data = await readJsonSafely(res);
                if (!res.ok || !data.id) {
                    throw new Error(data.error || data.message || `Nie udało się utworzyć projektu (HTTP ${res.status}).`);
                }
                newProjectForm.classList.add('hidden');
                projectNameInput.value = '';
                loadProjects();
            } catch (err) {
                console.error('Błąd tworzenia projektu:', err);
                if (feedback) {
                    feedback.textContent = err.message || 'Błąd podczas tworzenia projektu.';
                    feedback.classList.remove('hidden');
                }
            } finally {
                saveProjectBtn.disabled = false;
            }
        };

        newProjectBtn.addEventListener('click', () => {
            newProjectForm.classList.remove('hidden');
            projectNameInput.focus();
        });

        cancelProjectBtn.addEventListener('click', () => {
            newProjectForm.classList.add('hidden');
            projectNameInput.value = '';
        });

        saveProjectBtn.addEventListener('click', submitNewProject);
        projectNameInput.addEventListener('keydown', event => {
            if (event.key === 'Enter') {
                event.preventDefault();
                submitNewProject();
            } else if (event.key === 'Escape') {
                newProjectForm.classList.add('hidden');
                projectNameInput.value = '';
            }
        });
    }

    const deleteModal = document.getElementById('delete-project-modal');
    const confirmDeleteBtn = document.getElementById('confirm-delete-project');
    const cancelDeleteBtn = document.getElementById('cancel-delete-project');

    if (deleteModal) {
        let pendingDeleteId = null;

        const closeDeleteModal = () => {
            deleteModal.classList.add('hidden');
            pendingDeleteId = null;
        };

        window._openDeleteProjectModal = function (id, name) {
            pendingDeleteId = id;
            document.getElementById('delete-project-msg').textContent =
                `Czy na pewno chcesz usunąć projekt „${name}” wraz z jego urządzeniami i światłowodami? Tej operacji nie można cofnąć.`;
            deleteModal.classList.remove('hidden');
        };

        cancelDeleteBtn.addEventListener('click', closeDeleteModal);
        deleteModal.addEventListener('click', e => {
            if (e.target === deleteModal) closeDeleteModal();
        });
        document.addEventListener('keydown', e => {
            if (e.key === 'Escape' && !deleteModal.classList.contains('hidden')) {
                closeDeleteModal();
            }
        });

        confirmDeleteBtn.addEventListener('click', async () => {
            if (!pendingDeleteId) return;
            const feedback = document.getElementById('projects-feedback');
            if (feedback) feedback.classList.add('hidden');
            confirmDeleteBtn.disabled = true;
            confirmDeleteBtn.textContent = 'Usuwanie…';

            try {
                const res = await apiFetch(`/api/projects/${pendingDeleteId}`, { method: 'DELETE' });
                if (!res.ok) {
                    const data = await readJsonSafely(res);
                    throw new Error(data.error || `Nie udało się usunąć projektu (HTTP ${res.status}).`);
                }
                closeDeleteModal();
                loadProjects();
            } catch (err) {
                console.error('Błąd usuwania projektu:', err);
                closeDeleteModal();
                if (feedback) {
                    feedback.textContent = err.message || 'Błąd połączenia z serwerem.';
                    feedback.classList.remove('hidden');
                }
            } finally {
                confirmDeleteBtn.disabled = false;
                confirmDeleteBtn.innerHTML = '<i class="fa-solid fa-trash" aria-hidden="true"></i> Usuń projekt';
            }
        });
    }
});

function setAuthView(view) {
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    const subtitle = document.getElementById('auth-subtitle');
    const showRegistration = view === 'register';
    loginForm.classList.toggle('hidden', showRegistration);
    registerForm.classList.toggle('hidden', !showRegistration);
    document.getElementById('login-switch').classList.toggle('hidden', showRegistration);
    document.getElementById('register-switch').classList.toggle('hidden', !showRegistration);
    if (subtitle) {
        subtitle.textContent = showRegistration
            ? 'Utwórz konto — po rejestracji wymaga zatwierdzenia przez administratora'
            : 'Zaloguj się, aby zarządzać infrastrukturą sieciową';
    }
    if (!showRegistration) {
        loginForm.reset();
        registerForm.reset();
    }
    document.getElementById('error-message').classList.add('hidden');
    document.getElementById('success-message').classList.add('hidden');
}

function showError(msg) {
    const el = document.getElementById('error-message');
    el.textContent = msg;
    el.classList.remove('hidden');
    document.getElementById('success-message').classList.add('hidden');
}

function showSuccess(msg) {
    const el = document.getElementById('success-message');
    el.textContent = msg;
    el.classList.remove('hidden');
    document.getElementById('error-message').classList.add('hidden');
}

window.loadProjects = function () {
    const container = document.getElementById('projects-container');
    if (!container) return;

    const isAdmin = localStorage.getItem('role') === 'ADMIN';
    container.innerHTML = '<div class="loading">Ładowanie projektów…</div>';

    apiFetch('/api/projects')
        .then(async res => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.json();
        })
        .then(data => {
            if (!Array.isArray(data)) throw new Error('Nieprawidłowa lista projektów');
            container.replaceChildren();
            if (!data.length) {
                const empty = document.createElement('div');
                empty.className = 'empty-state-card';
                empty.innerHTML = `<i class="fa-regular fa-folder-open" aria-hidden="true"></i><p>${
                    isAdmin
                        ? 'Brak projektów. Kliknij „Nowy projekt”, aby rozpocząć.'
                        : 'Brak dostępnych projektów.'
                }</p>`;
                container.appendChild(empty);
                return;
            }

            data.forEach(project => {
                const card = document.createElement('article');
                card.className = 'project-card';

                const body = document.createElement('div');
                body.className = 'project-card-body';
                const badge = document.createElement('span');
                badge.className = 'project-id-pill';
                badge.textContent = `Projekt #${project.id}`;
                const title = document.createElement('h3');
                title.textContent = project.name;
                body.append(badge, title);

                const actions = document.createElement('div');
                actions.className = 'project-card-actions';

                const openLink = document.createElement('a');
                openLink.href = `map.html?projectId=${encodeURIComponent(project.id)}`;
                openLink.className = 'btn-primary';
                openLink.innerHTML = '<i class="fa-solid fa-map-location-dot" aria-hidden="true"></i> Otwórz mapę';
                actions.appendChild(openLink);

                if (isAdmin) {
                    const delBtn = document.createElement('button');
                    delBtn.type = 'button';
                    delBtn.className = 'btn-delete-project';
                    delBtn.innerHTML = '<i class="fa-solid fa-trash" aria-hidden="true"></i> Usuń';
                    delBtn.addEventListener('click', e => {
                        e.stopPropagation();
                        window._openDeleteProjectModal(project.id, project.name);
                    });
                    actions.appendChild(delBtn);
                }

                card.append(body, actions);
                container.appendChild(card);
            });
        })
        .catch(() => {
            container.innerHTML = '<div class="alert">Błąd podczas pobierania listy projektów.</div>';
        });
};

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
window.escapeHtml = escapeHtml;
