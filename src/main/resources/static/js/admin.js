document.addEventListener('DOMContentLoaded', async () => {
    const container = document.getElementById('pending-users');
    const activeContainer = document.getElementById('active-users');
    const pendingCount = document.getElementById('pending-count');
    const activeCount = document.getElementById('active-count');
    const error = document.getElementById('admin-error');
    const success = document.getElementById('admin-success');
    let isMainAdmin = false;

    function clearMessages() {
        error.classList.add('hidden');
        success.classList.add('hidden');
    }

    function showAdminError(msg) {
        error.textContent = msg;
        error.classList.remove('hidden');
        success.classList.add('hidden');
    }

    function showAdminSuccess(msg) {
        success.textContent = msg;
        success.classList.remove('hidden');
        error.classList.add('hidden');
    }

    function addDeleteControl(actionsRow, user) {
        if (!isMainAdmin) return;

        const deleteUser = document.createElement('button');
        deleteUser.type = 'button';
        deleteUser.className = 'btn-delete-project';
        deleteUser.innerHTML = '<i class="fa-solid fa-trash" aria-hidden="true"></i> Usuń';
        deleteUser.disabled = user.username === 'admin';
        if (deleteUser.disabled) {
            deleteUser.title = 'Główne konto administratora nie może zostać usunięte.';
        }
        deleteUser.addEventListener('click', async () => {
            if (!window.confirm(`Czy na pewno chcesz usunąć konto „${user.username}”?`)) {
                return;
            }
            clearMessages();
            deleteUser.disabled = true;
            try {
                const deletion = await apiFetch(`/api/admin/users/${encodeURIComponent(user.id)}`, {
                    method: 'DELETE'
                });
                if (!deletion.ok) {
                    const result = await deletion.json().catch(() => ({}));
                    throw new Error(result.error || `Nie udało się usunąć konta (HTTP ${deletion.status}).`);
                }
                await Promise.all([loadPendingUsers(), loadActiveUsers()]);
                showAdminSuccess(`Konto „${user.username}” zostało usunięte.`);
            } catch (exception) {
                showAdminError(exception.message);
                deleteUser.disabled = false;
            }
        });
        actionsRow.appendChild(deleteUser);
    }

    async function loadPendingUsers() {
        container.replaceChildren();
        const response = await apiFetch('/api/users/pending');
        if (!response.ok) {
            throw new Error(`Nie udało się pobrać użytkowników (HTTP ${response.status}).`);
        }
        const users = await response.json();
        if (!Array.isArray(users)) {
            throw new Error('Serwer zwrócił nieprawidłową listę użytkowników.');
        }
        if (pendingCount) pendingCount.textContent = String(users.length);
        if (users.length === 0) {
            const emptyMessage = document.createElement('div');
            emptyMessage.className = 'empty-state-card';
            emptyMessage.innerHTML = '<i class="fa-regular fa-circle-check" aria-hidden="true"></i><p>Brak kont oczekujących na zatwierdzenie.</p>';
            container.appendChild(emptyMessage);
            return;
        }

        users.forEach(user => {
            const card = document.createElement('section');
            card.className = 'project-card user-card';

            const head = document.createElement('div');
            head.className = 'user-card-head';
            const username = document.createElement('h3');
            username.textContent = user.username;
            const rolePill = document.createElement('span');
            rolePill.className = `role-badge${user.role === 'ADMIN' ? ' is-admin' : ''}`;
            rolePill.textContent = user.role === 'ADMIN' ? 'Administrator' : 'Operator';
            head.append(username, rolePill);

            const requestedRole = document.createElement('p');
            requestedRole.textContent = 'Status: oczekuje na aktywację przez administratora';

            const actions = document.createElement('div');
            actions.className = 'project-card-actions';

            const approve = document.createElement('button');
            approve.type = 'button';
            approve.className = 'btn-success flex-grow';
            approve.innerHTML = '<i class="fa-solid fa-check" aria-hidden="true"></i> Zatwierdź';
            approve.addEventListener('click', async () => {
                clearMessages();
                approve.disabled = true;
                try {
                    const approval = await apiFetch(`/api/users/${encodeURIComponent(user.id)}/approve`, {
                        method: 'POST'
                    });
                    if (!approval.ok) {
                        throw new Error(`Nie udało się aktywować konta (HTTP ${approval.status}).`);
                    }
                    await Promise.all([loadPendingUsers(), loadActiveUsers()]);
                    showAdminSuccess(`Konto „${user.username}” zostało zatwierdzone.`);
                } catch (exception) {
                    showAdminError(exception.message);
                    approve.disabled = false;
                }
            });

            actions.appendChild(approve);
            addDeleteControl(actions, user);
            card.append(head, requestedRole, actions);
            container.appendChild(card);
        });
    }

    async function loadActiveUsers() {
        activeContainer.replaceChildren();
        const response = await apiFetch('/api/admin/users');
        if (!response.ok) {
            throw new Error(`Nie udało się pobrać aktywnych użytkowników (HTTP ${response.status}).`);
        }
        const users = await response.json();
        if (!Array.isArray(users)) {
            throw new Error('Serwer zwrócił nieprawidłową listę aktywnych użytkowników.');
        }
        if (activeCount) activeCount.textContent = String(users.length);
        if (users.length === 0) {
            const emptyMessage = document.createElement('div');
            emptyMessage.className = 'empty-state-card';
            emptyMessage.innerHTML = '<i class="fa-regular fa-user" aria-hidden="true"></i><p>Brak aktywnych użytkowników.</p>';
            activeContainer.appendChild(emptyMessage);
            return;
        }

        users.forEach(user => {
            const card = document.createElement('section');
            card.className = 'project-card user-card';

            const head = document.createElement('div');
            head.className = 'user-card-head';
            const username = document.createElement('h3');
            username.textContent = user.username;
            const rolePill = document.createElement('span');
            rolePill.className = `role-badge${user.role === 'ADMIN' ? ' is-admin' : ''}`;
            rolePill.textContent = user.role === 'ADMIN' ? 'Administrator' : 'Operator';
            head.append(username, rolePill);

            const roleEditor = document.createElement('div');
            roleEditor.className = 'form-group role-editor-group';
            const label = document.createElement('label');
            label.textContent = 'Przypisana rola';
            const select = document.createElement('select');
            select.setAttribute('aria-label', `Rola użytkownika ${user.username}`);
            select.innerHTML = '<option value="USER">Operator</option><option value="ADMIN">Administrator</option>';
            select.value = user.role === 'ADMIN' ? 'ADMIN' : 'USER';
            roleEditor.append(label, select);

            const actions = document.createElement('div');
            actions.className = 'project-card-actions';

            const saveRole = document.createElement('button');
            saveRole.type = 'button';
            saveRole.className = 'btn-primary flex-grow';
            saveRole.innerHTML = '<i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> Zapisz rolę';
            if (user.username === 'admin') {
                select.disabled = true;
                saveRole.disabled = true;
                saveRole.title = 'Rola głównego administratora nie może zostać zmieniona.';
            }
            saveRole.addEventListener('click', async () => {
                clearMessages();
                saveRole.disabled = true;
                try {
                    const update = await apiFetch(`/api/admin/users/${encodeURIComponent(user.id)}/role`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ role: select.value })
                    });
                    if (!update.ok) {
                        const result = await update.json().catch(() => ({}));
                        throw new Error(result.error || `Nie udało się zmienić roli (HTTP ${update.status}).`);
                    }
                    await loadActiveUsers();
                    showAdminSuccess(`Zaktualizowano rolę użytkownika „${user.username}”.`);
                } catch (exception) {
                    showAdminError(exception.message);
                    saveRole.disabled = false;
                }
            });

            actions.appendChild(saveRole);
            addDeleteControl(actions, user);
            card.append(head, roleEditor, actions);
            activeContainer.appendChild(card);
        });
    }

    try {
        const response = await apiFetch('/api/auth/session');
        const session = await response.json();
        if (!response.ok || !session.success || session.role !== 'ADMIN') {
            window.location.replace(session.success ? 'projects.html' : 'index.html');
            return;
        }
        localStorage.setItem('username', session.username);
        localStorage.setItem('role', session.role);
        const greeting = document.getElementById('user-greeting');
        if (greeting) {
            greeting.innerHTML = `<i class="fa-solid fa-user-shield" aria-hidden="true"></i> ${escapeHtml(session.username)}`;
        }
        isMainAdmin = session.username === 'admin';
        await Promise.all([loadPendingUsers(), loadActiveUsers()]);
    } catch (exception) {
        showAdminError(exception.message || 'Nie udało się załadować panelu administracyjnego.');
    }
});
