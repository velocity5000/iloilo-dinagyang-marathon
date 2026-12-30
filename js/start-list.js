/* =========================================
   IDM START LIST - PUBLIC DIRECTORY
   Data is retrieved once when the page opens.
   Distance changes and searches are local.
========================================= */
(() => {
    'use strict';

    // Replace this after deploying the Google Apps Script web app.
    const START_LIST_API_URL = 'https://script.google.com/macros/s/AKfycbwNs-c55MPtP7-e_BsGk_M1STF8gK6hr3j283TZaq3uzrOSpUm9U20OwII798i3J2lq/exec';
    const DISTANCES = ['5KM', '10KM', '21KM', '42KM'];
    const GENDER_ORDER = ['MALE', 'FEMALE', 'GENDER PENDING'];
    const AGE_ORDER = ['19 AND BELOW', '20-29', '30-39', '40-49', '50-59', '60 AND UP', 'AGE GROUP PENDING'];

    const directory = document.getElementById('participantDirectory');
    const status = document.getElementById('startListStatus');
    const searchInput = document.getElementById('participantSearch');
    const clearSearch = document.getElementById('clearParticipantSearch');
    const refreshButton = document.getElementById('refreshStartList');
    const tabs = [...document.querySelectorAll('.distance-tab')];

    let participants = [];
    let selectedDistance = '5KM';

    function normalize(value) {
        return String(value || '').trim().replace(/\s+/g, ' ').toUpperCase();
    }

    function normalizeDistance(value) {
        const distance = normalize(value).replace(/\s/g, '');
        const aliases = { '5K': '5KM', '10K': '10KM', '21K': '21KM', '42K': '42KM' };
        return aliases[distance] || distance;
    }

    function normalizeGender(value) {
        const gender = normalize(value);
        if (gender === 'M' || gender === 'MALE') return 'MALE';
        if (gender === 'F' || gender === 'FEMALE') return 'FEMALE';
        return 'GENDER PENDING';
    }

    function normalizeAgeGroup(value) {
        // Accept the exact labels used in the Google Sheet, plus common variants.
        const age = normalize(value).replace(/[–—]/g, '-').replace(/\s+/g, '');
        const aliases = {
            '19ANDBELOW': '19 AND BELOW',
            '19&BELOW': '19 AND BELOW',
            '19BELOW': '19 AND BELOW',
            '20-29': '20-29',
            '20TO29': '20-29',
            '30-39': '30-39',
            '30TO39': '30-39',
            '40-49': '40-49',
            '40TO49': '40-49',
            '50-59': '50-59',
            '50TO59': '50-59',
            '60ANDUP': '60 AND UP',
            '60&UP': '60 AND UP',
            '60+': '60 AND UP',
            '60ORABOVE': '60 AND UP'
        };
        const normalized = aliases[age] || normalize(value);
        return AGE_ORDER.includes(normalized) ? normalized : 'AGE GROUP PENDING';
    }

    function showStatus(message, isError = false) {
        status.hidden = false;
        status.classList.toggle('error', isError);
        status.innerHTML = isError
            ? `<span>${message}</span>`
            : `<span class="start-list-spinner" aria-hidden="true"></span><span>${message}</span>`;
        directory.innerHTML = '';
    }

    function setLoading(loading) {
        refreshButton.disabled = loading;
        refreshButton.classList.toggle('is-loading', loading);
    }

    function fetchParticipants() {
        if (!START_LIST_API_URL.startsWith('https://script.google.com/')) {
            showStatus('THE START LIST CONNECTION HAS NOT BEEN CONFIGURED YET.', true);
            return;
        }

        showStatus('LOADING PARTICIPANT LIST...');
        setLoading(true);

        const callbackName = `idmStartListCallback_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
        const script = document.createElement('script');
        const timeout = window.setTimeout(() => finishError(), 20000);
        let completed = false;

        function cleanup() {
            if (completed) return;
            completed = true;
            clearTimeout(timeout);
            script.remove();
            delete window[callbackName];
            setLoading(false);
        }

        function finishError() {
            cleanup();
            showStatus('WE COULD NOT LOAD THE START LIST. PLEASE TRY AGAIN.', true);
        }

        window[callbackName] = (result) => {
            if (completed) return;
            cleanup();
            if (!result || !result.success || !Array.isArray(result.participants)) {
                showStatus('WE COULD NOT LOAD THE START LIST. PLEASE TRY AGAIN.', true);
                return;
            }
            participants = result.participants.map(person => ({
                firstName: normalize(person.firstName),
                lastName: normalize(person.lastName),
                distance: normalizeDistance(person.distance),
                gender: normalizeGender(person.gender),
                ageGroup: normalizeAgeGroup(person.ageGroup)
            })).filter(person => (person.firstName || person.lastName) && DISTANCES.includes(person.distance));
            renderParticipants();
        };

        script.onerror = finishError;
        script.src = `${START_LIST_API_URL}${START_LIST_API_URL.includes('?') ? '&' : '?'}callback=${callbackName}&_=${Date.now()}`;
        document.head.appendChild(script);
    }

    function compareNames(a, b) {
        const last = a.lastName.localeCompare(b.lastName, 'en', { sensitivity: 'base' });
        return last || a.firstName.localeCompare(b.firstName, 'en', { sensitivity: 'base' });
    }

    function renderParticipants() {
        const query = normalize(searchInput.value);
        clearSearch.hidden = !query;

        const filtered = participants
            .filter(person => person.distance === selectedDistance)
            .filter(person => !query || `${person.firstName} ${person.lastName}`.includes(query) || `${person.lastName} ${person.firstName}`.includes(query));

        const grouped = {};
        GENDER_ORDER.forEach(gender => grouped[gender] = {});

        filtered.forEach(person => {
            if (!grouped[person.gender][person.ageGroup]) grouped[person.gender][person.ageGroup] = [];
            grouped[person.gender][person.ageGroup].push(person);
        });

        GENDER_ORDER.forEach(gender => {
            Object.values(grouped[gender]).forEach(list => list.sort(compareNames));
        });

        status.hidden = true;
        directory.innerHTML = '';

        const hasMatches = GENDER_ORDER.some(gender => Object.keys(grouped[gender]).length);
        if (!hasMatches) {
            const empty = document.createElement('div');
            empty.className = 'start-list-empty';
            empty.textContent = query
                ? 'NO MATCHING PARTICIPANTS FOUND. PLEASE CHECK THE SPELLING OR TRY ANOTHER NAME.'
                : `NO PARTICIPANTS ARE CURRENTLY LISTED FOR ${selectedDistance}. PLEASE CHECK BACK LATER.`;
            directory.appendChild(empty);
            return;
        }

        GENDER_ORDER.forEach(gender => {
            const ageGroups = Object.keys(grouped[gender]).sort((a, b) => AGE_ORDER.indexOf(a) - AGE_ORDER.indexOf(b));
            if (!ageGroups.length) return;

            const card = document.createElement('section');
            card.className = 'participant-gender-card';

            const heading = document.createElement('h3');
            heading.className = 'participant-gender-heading';
            heading.textContent = gender;
            card.appendChild(heading);

            ageGroups.forEach(ageGroup => {
                const ageSection = document.createElement('div');
                ageSection.className = 'participant-age-group';
                const ageHeading = document.createElement('h4');
                ageHeading.className = 'participant-age-heading';
                ageHeading.textContent = `AGE GROUP: ${ageGroup}`;
                ageSection.appendChild(ageHeading);

                const names = document.createElement('div');
                names.className = 'participant-names';
                grouped[gender][ageGroup].forEach(person => {
                    const name = document.createElement('div');
                    name.className = 'participant-name';
                    name.textContent = [person.lastName, person.firstName].filter(Boolean).join(', ') || 'NAME PENDING';
                    names.appendChild(name);
                });
                ageSection.appendChild(names);
                card.appendChild(ageSection);
            });
            directory.appendChild(card);
        });
    }

    tabs.forEach(tab => tab.addEventListener('click', () => {
        selectedDistance = tab.dataset.distance;
        tabs.forEach(item => {
            const active = item === tab;
            item.classList.toggle('active', active);
            item.setAttribute('aria-selected', String(active));
        });
        renderParticipants();
    }));

    searchInput.addEventListener('input', renderParticipants);
    clearSearch.addEventListener('click', () => {
        searchInput.value = '';
        renderParticipants();
        searchInput.focus();
    });
    refreshButton.addEventListener('click', fetchParticipants);

    fetchParticipants();
})();
