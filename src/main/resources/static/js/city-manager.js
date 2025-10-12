class CityManager {
    constructor() {
        this.baseUrl = '/api/cities';
        this.currentPage = 0;
        this.pageSize = 10;
        this.sortBy = 'id';
        this.sortDir = 'asc';
        this.searchTerm = '';
        this.cityToDelete = null;
        this.isOwnUpdate = false;
        this.connectWebSocket();
        this.init();
    }

    async init() {
        await this.loadCities();
    }

    // Загрузка списка городов
    async loadCities(page = 0, updateOnlyTable = false) {
        if (!updateOnlyTable) {
            this.showLoading();
        }

        this.currentPage = page;

        const params = new URLSearchParams({
            page: page,
            size: this.pageSize,
            sortBy: this.sortBy,
            sortDir: this.sortDir
        });

        if (this.searchTerm) {
            params.append('search', this.searchTerm);
        }

        try {
            const response = await fetch(`${this.baseUrl}?${params}`);
            if (!response.ok) throw new Error('Network error');

            const data = await response.json();

            if (updateOnlyTable) {
                this.renderCityTableOnly(data);
            } else {
                this.renderCityList(data);
            }
        } catch (error) {
            if (updateOnlyTable) {
                console.error('Error updating cities table:', error);
            } else {
                this.showError('Error loading cities: ' + error.message);
            }
        }
    }

    // Отображение полного списка городов
    renderCityList(data) {
        const html = `
            <div class="d-flex justify-content-between align-items-center mb-4 fade-in">
                <h1><i class="fas fa-city"></i> Cities</h1>
                <div>
                    <button class="btn btn-primary me-2" onclick="cityManager.showCityForm()">
                        <i class="fas fa-plus"></i> Add New City
                    </button>
                    <button class="btn btn-outline-success" onclick="cityManager.showCreateGovernorModal()">
                        <i class="fas fa-user-plus"></i> Create Governor
                    </button>
                </div>
            </div>

            <div class="search-form mb-4 fade-in">
                <div class="row g-3">
                    <div class="col-md-8">
                        <input type="text" id="searchInput" class="form-control"
                               value="${this.searchTerm}" placeholder="Search cities by name...">
                    </div>
                    <div class="col-md-4">
                        <button class="btn btn-outline-primary" onclick="cityManager.search()">
                            <i class="fas fa-search"></i> Search
                        </button>
                        <button class="btn btn-outline-secondary" onclick="cityManager.clearSearch()">
                            <i class="fas fa-times"></i> Clear
                        </button>
                    </div>
                </div>
            </div>

            <div class="table-container fade-in">
                <!-- Таблица будет загружена через renderCityTableOnly -->
            </div>
        `;

        document.getElementById('app-content').innerHTML = html;

        // Рендерим таблицу отдельно
        this.renderCityTableOnly(data);
    }

    // Рендеринг только таблицы городов
    renderCityTableOnly(data) {
        const tableHtml = `
            <div class="table-responsive">
                <table class="table table-striped table-hover">
                    <thead class="table-dark">
                        <tr>
                            <th><a href="#" onclick="cityManager.sort('id')">ID <i class="fas fa-sort"></i></a></th>
                            <th><a href="#" onclick="cityManager.sort('name')">Name <i class="fas fa-sort"></i></a></th>
                            <th>Coordinates</th>
                            <th>Area</th>
                            <th>Population</th>
                            <th>Climate</th>
                            <th>Capital</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${data.cities && data.cities.length > 0 ?
            data.cities.map(city => this.renderCityRow(city)).join('') :
            `<tr>
                                <td colspan="8" class="text-center text-muted py-4">
                                    <i class="fas fa-inbox fa-2x mb-2"></i><br>
                                    No cities found
                                    ${this.searchTerm ? ' matching your search criteria' : ''}
                                </td>
                            </tr>`
        }
                    </tbody>
                </table>
            </div>
            ${this.renderPagination(data)}
        `;

        // Находим контейнер таблицы и обновляем только его
        const tableContainer = document.querySelector('.table-container');
        if (tableContainer) {
            tableContainer.innerHTML = tableHtml;
        } else {
            // Если контейнера нет, перезагружаем всю страницу
            this.renderCityList(data);
        }
    }

    // Рендер строки города в таблице
    renderCityRow(city) {
        return `
            <tr>
                <td>${city.id}</td>
                <td>${this.escapeHtml(city.name)}</td>
                <td>${city.coordinates ? `X: ${city.coordinates.x}, Y: ${city.coordinates.y}` : 'N/A'}</td>
                <td>${city.area || 'N/A'}</td>
                <td>${city.population ? city.population.toLocaleString() : 'N/A'}</td>
                <td>${city.climate || 'N/A'}</td>
                <td>${city.capital ? '<span class="badge bg-success">Yes</span>' : '<span class="badge bg-secondary">No</span>'}</td>
                <td>
                    <div class="btn-group">
                        <button class="btn btn-sm btn-outline-info" onclick="cityManager.showCityDetail(${city.id})">
                            <i class="fas fa-eye"></i>
                        </button>
                        <button class="btn btn-sm btn-outline-warning" onclick="cityManager.editCity(${city.id})">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button class="btn btn-sm btn-outline-danger" onclick="cityManager.deleteCity(${city.id})">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }

    // Пагинация
    renderPagination(data) {
        if (data.totalPages <= 1) return '';

        return `
            <nav aria-label="Page navigation">
                <ul class="pagination justify-content-center">
                    <li class="page-item ${data.currentPage === 0 ? 'disabled' : ''}">
                        <a class="page-link" href="#" onclick="cityManager.loadCities(${data.currentPage - 1})">Previous</a>
                    </li>

                    ${Array.from({length: data.totalPages}, (_, i) => `
                        <li class="page-item ${i === data.currentPage ? 'active' : ''}">
                            <a class="page-link" href="#" onclick="cityManager.loadCities(${i})">${i + 1}</a>
                        </li>
                    `).join('')}

                    <li class="page-item ${data.currentPage === data.totalPages - 1 ? 'disabled' : ''}">
                        <a class="page-link" href="#" onclick="cityManager.loadCities(${data.currentPage + 1})">Next</a>
                    </li>
                </ul>
            </nav>
        `;
    }

    // Показать страницу специальных операций
    showSpecialOperations() {
        const html = `
            <div class="d-flex justify-content-between align-items-center mb-4 fade-in">
                <h1><i class="fas fa-tools"></i> Special Operations</h1>
                <button class="btn btn-outline-secondary" onclick="cityManager.showCityList()">
                    <i class="fas fa-arrow-left"></i> Back to Cities
                </button>
            </div>

            <div class="row fade-in">
                <!-- Operation 1: Delete by Climate -->
                <div class="col-md-6 mb-4">
                    <div class="card h-100">
                        <div class="card-header bg-danger text-white">
                            <i class="fas fa-trash"></i> Delete Cities by Climate
                        </div>
                        <div class="card-body">
                            <p class="card-text">Delete all cities with selected climate type.</p>
                            <div class="mb-3">
                                <label class="form-label">Select Climate:</label>
                                <select id="climateSelect" class="form-select">
                                    <option value="">Select climate...</option>
                                    <option value="RAIN_FOREST">Rain Forest</option>
                                    <option value="TROPICAL_SAVANNA">Tropical Savanna</option>
                                    <option value="OCEANIC">Oceanic</option>
                                </select>
                            </div>
                            <button class="btn btn-danger w-100 btn-operation" onclick="cityManager.deleteByClimate()">
                                <i class="fas fa-trash"></i> Delete Cities
                            </button>
                        </div>
                    </div>
                </div>

                <!-- Operation 2: Average Meters -->
                <div class="col-md-6 mb-4">
                    <div class="card h-100">
                        <div class="card-header bg-info text-white">
                            <i class="fas fa-chart-line"></i> Average Meters Above Sea Level
                        </div>
                        <div class="card-body">
                            <p class="card-text">Calculate average meters above sea level for all cities.</p>
                            <button class="btn btn-info w-100 btn-operation" onclick="cityManager.getAverageMeters()">
                                <i class="fas fa-calculator"></i> Calculate Average
                            </button>
                        </div>
                    </div>
                </div>

                <!-- Operation 3: Unique Car Codes -->
                <div class="col-md-6 mb-4">
                    <div class="card h-100">
                        <div class="card-header bg-warning text-white">
                            <i class="fas fa-list"></i> Unique Car Codes
                        </div>
                        <div class="card-body">
                            <p class="card-text">Get list of all unique car codes in the database.</p>
                            <button class="btn btn-warning w-100 btn-operation" onclick="cityManager.getUniqueCarCodes()">
                                <i class="fas fa-car"></i> Get Car Codes
                            </button>
                        </div>
                    </div>
                </div>

                <!-- Operation 4: Calculate Distances -->
                <div class="col-md-6 mb-4">
                    <div class="card h-100">
                        <div class="card-header bg-success text-white">
                            <i class="fas fa-route"></i> Calculate Distances
                        </div>
                        <div class="card-body">
                            <p class="card-text">Calculate distances between cities with maximum area and population.</p>
                            <button class="btn btn-success w-100 btn-operation" onclick="cityManager.calculateDistances()">
                                <i class="fas fa-route"></i> Calculate Distances
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Fixed Results Section -->
            <div class="fixed-bottom p-3" style="z-index: 1050;">
                <div id="specialOperationResult" class="operation-result" style="display: none; max-width: 500px; margin: 0 auto;"></div>
            </div>
        `;

        document.getElementById('app-content').innerHTML = html;
    }

    // Показать детали города
    async showCityDetail(id) {
        this.showLoading();
        try {
            const response = await fetch(`${this.baseUrl}/${id}`);
            if (!response.ok) throw new Error('City not found');

            const city = await response.json();
            this.renderCityDetail(city);
        } catch (error) {
            this.showError('Error loading city: ' + error.message);
        }
    }

    // Рендер деталей города
    renderCityDetail(city) {
        const html = `
            <div class="d-flex justify-content-between align-items-center mb-4 fade-in">
                <h1><i class="fas fa-city"></i> ${this.escapeHtml(city.name)}</h1>
                <div>
                    <button class="btn btn-warning me-2" onclick="cityManager.editCity(${city.id})">
                        <i class="fas fa-edit"></i> Edit
                    </button>
                    <button class="btn btn-outline-secondary" onclick="cityManager.showCityList()">
                        <i class="fas fa-arrow-left"></i> Back to Cities
                    </button>
                </div>
            </div>

            <div class="detail-container fade-in">
                <div class="detail-section">
                    <h5><i class="fas fa-info-circle"></i> Basic Information</h5>
                    <div class="row">
                        <div class="col-md-6">
                            <div class="mb-3">
                                <span class="detail-label">ID:</span>
                                <span class="detail-value">${city.id}</span>
                            </div>
                            <div class="mb-3">
                                <span class="detail-label">Name:</span>
                                <span class="detail-value">${this.escapeHtml(city.name)}</span>
                            </div>
                            <div class="mb-3">
                                <span class="detail-label">Area:</span>
                                <span class="detail-value">${city.area} km²</span>
                            </div>
                            <div class="mb-3">
                                <span class="detail-label">Population:</span>
                                <span class="detail-value">${city.population.toLocaleString()}</span>
                            </div>
                        </div>
                        <div class="col-md-6">
                            <div class="mb-3">
                                <span class="detail-label">Creation Date:</span>
                                <span class="detail-value">${new Date(city.creationDate).toLocaleString()}</span>
                            </div>
                            <div class="mb-3">
                                <span class="detail-label">Capital:</span>
                                <span class="detail-value">
                                    ${city.capital ? '<span class="badge bg-success">Yes</span>' : '<span class="badge bg-secondary">No</span>'}
                                </span>
                            </div>
                            <div class="mb-3">
                                <span class="detail-label">Establishment Date:</span>
                                <span class="detail-value">
                                    ${city.establishmentDate ? new Date(city.establishmentDate).toLocaleString() : 'Not specified'}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                ${city.coordinates ? `
                <div class="detail-section">
                    <h5><i class="fas fa-map-marker-alt"></i> Coordinates</h5>
                    <div class="row">
                        <div class="col-md-6">
                            <div class="mb-3">
                                <span class="detail-label">X Coordinate:</span>
                                <span class="detail-value">${city.coordinates.x}</span>
                            </div>
                        </div>
                        <div class="col-md-6">
                            <div class="mb-3">
                                <span class="detail-label">Y Coordinate:</span>
                                <span class="detail-value">${city.coordinates.y}</span>
                            </div>
                        </div>
                    </div>
                </div>
                ` : ''}

                <div class="detail-section">
                    <h5><i class="fas fa-chart-bar"></i> Additional Information</h5>
                    <div class="row">
                        <div class="col-md-6">
                            <div class="mb-3">
                                <span class="detail-label">Meters Above Sea Level:</span>
                                <span class="detail-value">${city.metersAboveSeaLevel ? city.metersAboveSeaLevel + ' m' : 'Not specified'}</span>
                            </div>
                            <div class="mb-3">
                                <span class="detail-label">Car Code:</span>
                                <span class="detail-value">${city.carCode || 'Not specified'}</span>
                            </div>
                        </div>
                        <div class="col-md-6">
                            <div class="mb-3">
                                <span class="detail-label">Climate:</span>
                                <span class="detail-value">
                                    ${city.climate ? `<span class="badge bg-info">${city.climate}</span>` : 'Not specified'}
                                </span>
                            </div>
                            <div class="mb-3">
                                <span class="detail-label">Standard of Living:</span>
                                <span class="detail-value">
                                    ${city.standardOfLiving ? `<span class="badge bg-warning">${city.standardOfLiving}</span>` : 'Not specified'}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                ${city.governor ? `
                <div class="detail-section">
                    <h5><i class="fas fa-user-tie"></i> Governor Information</h5>
                    <div class="row">
                        <div class="col-md-6">
                            <div class="mb-3">
                                <span class="detail-label">ID:</span>
                                <span class="detail-value">${city.governor.id}</span>
                            </div>
                            <div class="mb-3">
                                <span class="detail-label">Height:</span>
                                <span class="detail-value">${city.governor.height} m</span>
                            </div>
                        </div>
                    </div>
                </div>
                ` : ''}

                <div class="d-flex justify-content-end">
                    <button class="btn btn-danger" onclick="cityManager.deleteCity(${city.id})">
                        <i class="fas fa-trash"></i> Delete City
                    </button>
                </div>
            </div>
        `;

        document.getElementById('app-content').innerHTML = html;
    }

    // Показать форму создания/редактирования города
    async showCityForm(city = null) {
        const isEdit = city !== null;

        // Загружаем доступные климаты
        let climates = [];
        try {
            const response = await fetch(`${this.baseUrl}/climates`);
            climates = await response.json();
        } catch (error) {
            console.error('Error loading climates:', error);
        }

        const html = `
            <div class="modal-header">
                <h5 class="modal-title">${isEdit ? 'Edit City' : 'Add New City'}</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
                <form id="cityForm" onsubmit="event.preventDefault(); cityManager.saveCity()">
                    <input type="hidden" id="cityId" value="${isEdit ? city.id : ''}">

                    <!-- Basic Information -->
                    <div class="form-section mb-4">
                        <h5><i class="fas fa-info-circle"></i> Basic Information</h5>
                        <div class="row">
                            <div class="col-md-6">
                                <div class="mb-3">
                                    <label for="name" class="form-label">City Name *</label>
                                    <input type="text" class="form-control" id="name"
                                           value="${isEdit ? this.escapeHtml(city.name) : ''}" required>
                                    <div class="invalid-feedback" id="nameError"></div>
                                </div>
                            </div>
                            <div class="col-md-6">
                                <div class="mb-3">
                                    <label for="area" class="form-label">Area (km²) *</label>
                                    <input type="number" class="form-control" id="area"
                                           value="${isEdit ? city.area : ''}" min="1" required>
                                    <div class="invalid-feedback" id="areaError"></div>
                                </div>
                            </div>
                        </div>
                        <div class="row">
                            <div class="col-md-6">
                                <div class="mb-3">
                                    <label for="population" class="form-label">Population *</label>
                                    <input type="number" class="form-control" id="population"
                                           value="${isEdit ? city.population : ''}" min="1" required>
                                    <div class="invalid-feedback" id="populationError"></div>
                                </div>
                            </div>
                            <div class="col-md-6">
                                <div class="mb-3">
                                    <label for="capital" class="form-label">Capital</label>
                                    <select class="form-select" id="capital">
                                        <option value="">Select...</option>
                                        <option value="true" ${isEdit && city.capital ? 'selected' : ''}>Yes</option>
                                        <option value="false" ${isEdit && city.capital === false ? 'selected' : ''}>No</option>
                                    </select>
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- Coordinates -->
                    <div class="form-section mb-4">
                        <h5><i class="fas fa-map-marker-alt"></i> Coordinates</h5>
                        <div class="row">
                            <div class="col-md-6">
                                <div class="mb-3">
                                    <label for="coordinatesX" class="form-label">X Coordinate</label>
                                    <input type="number" step="0.01" class="form-control" id="coordinatesX"
                                           value="${isEdit && city.coordinates ? city.coordinates.x : '0'}" required>
                                    <div class="invalid-feedback" id="coordinatesXError"></div>
                                </div>
                            </div>
                            <div class="col-md-6">
                                <div class="mb-3">
                                    <label for="coordinatesY" class="form-label">Y Coordinate</label>
                                    <input type="number" class="form-control" id="coordinatesY"
                                           value="${isEdit && city.coordinates ? city.coordinates.y : '0'}"
                                           min="-958" required>
                                    <div class="invalid-feedback" id="coordinatesYError"></div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- Additional Information -->
                    <div class="form-section mb-4">
                        <h5><i class="fas fa-chart-bar"></i> Additional Information</h5>
                        <div class="row">
                            <div class="col-md-6">
                                <div class="mb-3">
                                    <label for="metersAboveSeaLevel" class="form-label">Meters Above Sea Level</label>
                                    <input type="number" class="form-control" id="metersAboveSeaLevel"
                                           value="${isEdit ? city.metersAboveSeaLevel || '' : ''}">
                                </div>
                            </div>
                            <div class="col-md-6">
                                <div class="mb-3">
                                    <label for="carCode" class="form-label">Car Code</label>
                                    <input type="number" class="form-control" id="carCode"
                                           value="${isEdit ? city.carCode || '' : ''}" min="1" max="1000">
                                    <div class="invalid-feedback" id="carCodeError"></div>
                                </div>
                            </div>
                        </div>
                        <div class="row">
                            <div class="col-md-6">
                                <div class="mb-3">
                                    <label for="climate" class="form-label">Climate</label>
                                    <select class="form-select" id="climate">
                                        <option value="">Select climate...</option>
                                        ${climates.map(climate => `
                                            <option value="${climate}" ${isEdit && city.climate === climate ? 'selected' : ''}>
                                                ${climate}
                                            </option>
                                        `).join('')}
                                    </select>
                                </div>
                            </div>
                            <div class="col-md-6">
                                <div class="mb-3">
                                    <label for="standardOfLiving" class="form-label">Standard of Living</label>
                                    <select class="form-select" id="standardOfLiving">
                                        <option value="">Select standard of living...</option>
                                        <option value="HIGH" ${isEdit && city.standardOfLiving === 'HIGH' ? 'selected' : ''}>High</option>
                                        <option value="LOW" ${isEdit && city.standardOfLiving === 'LOW' ? 'selected' : ''}>Low</option>
                                        <option value="VERY_LOW" ${isEdit && city.standardOfLiving === 'VERY_LOW' ? 'selected' : ''}>Very Low</option>
                                    </select>
                                </div>
                            </div>
                        </div>
                        <div class="row">
                            <div class="col-md-6">
                                <div class="mb-3">
                                    <label for="establishmentDate" class="form-label">Establishment Date</label>
                                    <input type="datetime-local" class="form-control" id="establishmentDate"
                                           value="${isEdit && city.establishmentDate ? this.formatDateTimeLocal(city.establishmentDate) : ''}">
                                </div>
                            </div>
                            <div class="col-md-6">
                                <div class="mb-3">
                                    <label for="governorSelect" class="form-label">Governor</label>
                                    <select class="form-select" id="governorSelect" style="max-height: 200px; overflow-y: auto;">
                                        <option value="">-- Select Governor --</option>
                                        <!-- Список будет заполнен через JavaScript -->
                                    </select>
                                    <small class="form-text text-muted">
                                        <a href="#" onclick="cityManager.showCreateGovernorModal()">Create new governor</a>
                                    </small>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="d-flex justify-content-end gap-2">
                        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Cancel</button>
                        <button type="submit" class="btn btn-primary">
                            <i class="fas fa-save"></i>
                            ${isEdit ? 'Update City' : 'Create City'}
                        </button>
                    </div>
                </form>
            </div>
        `;

        document.getElementById('city-modal-content').innerHTML = html;
        const modal = new bootstrap.Modal(document.getElementById('cityModal'));
        modal.show();

        // Загружаем список губернаторов после показа модального окна
        setTimeout(() => {
            this.loadGovernorsForCityForm().then(() => {
                // Устанавливаем выбранного губернатора при редактировании
                if (isEdit && city.governor && city.governor.id) {
                    const select = document.getElementById('governorSelect');
                    if (select) {
                        select.value = city.governor.id;
                    }
                }
            });
        }, 100);
    }

    // Сохранить город
    async saveCity() {
        this.clearErrors();
        this.isOwnUpdate = true;

        const formData = {
            name: document.getElementById('name').value,
            area: parseInt(document.getElementById('area').value),
            population: parseInt(document.getElementById('population').value),
            coordinates: {
                x: parseFloat(document.getElementById('coordinatesX').value),
                y: parseInt(document.getElementById('coordinatesY').value)
            }
        };

        // Опциональные поля
        const capital = document.getElementById('capital').value;
        if (capital !== '') formData.capital = capital === 'true';

        const metersAboveSeaLevel = document.getElementById('metersAboveSeaLevel').value;
        if (metersAboveSeaLevel) formData.metersAboveSeaLevel = parseInt(metersAboveSeaLevel);

        const carCode = document.getElementById('carCode').value;
        if (carCode) formData.carCode = parseInt(carCode);

        const climate = document.getElementById('climate').value;
        if (climate) formData.climate = climate;

        const standardOfLiving = document.getElementById('standardOfLiving').value;
        if (standardOfLiving) formData.standardOfLiving = standardOfLiving;

        const establishmentDate = document.getElementById('establishmentDate').value;
        if (establishmentDate) formData.establishmentDate = establishmentDate + ':00';

        const governorId = document.getElementById('governorSelect').value;
        if (governorId) {
            formData.governor = { id: parseInt(governorId) };
        }

        const id = document.getElementById('cityId').value;
        const url = id ? `${this.baseUrl}/${id}` : this.baseUrl;
        const method = id ? 'PUT' : 'POST';

        try {
            const response = await fetch(url, {
                method: method,
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(formData)
            });

            const result = await response.json();

            if (response.ok) {
                bootstrap.Modal.getInstance(document.getElementById('cityModal')).hide();
                this.showOperationResult('City ' + (id ? 'updated' : 'created') + ' successfully!', true);

                // Обновляем только таблицу
                await this.loadCities(0, true);
                this.notifyUpdate();
            } else {
                // Обработка ошибок валидации
                if (result.errors) {
                    this.displayValidationErrors(result.errors);
                } else {
                    this.showOperationResult(result.error || 'Error saving city', false);
                }
            }
        } catch (error) {
            this.showOperationResult('Error saving city: ' + error.message, false);
        }
    }

    // Показать модальное окно создания губернатора
    showCreateGovernorModal() {
        console.log('showCreateGovernorModal called');

        const governorForm = document.getElementById('governorForm');
        const heightInput = document.getElementById('governorHeightInput');

        if (!governorForm || !heightInput) {
            console.error('Governor form elements not found!');
            return;
        }

        governorForm.reset();
        heightInput.classList.remove('is-invalid');

        const errorElement = document.getElementById('governorHeightError');
        if (errorElement) {
            errorElement.textContent = '';
        }

        const modalElement = document.getElementById('governorModal');
        if (modalElement) {

            const modal = bootstrap.Modal.getOrCreateInstance(modalElement);
            modal.show();

            modalElement.addEventListener('hidden.bs.modal', () => {
                this.resetGovernorForm();
            });
        } else {
            console.error('Governor modal element not found!');
        }
    }

    resetGovernorForm() {
        const governorForm = document.getElementById('governorForm');
        const heightInput = document.getElementById('governorHeightInput');
        const errorElement = document.getElementById('governorHeightError');

        if (governorForm) governorForm.reset();
        if (heightInput) {
            heightInput.classList.remove('is-invalid');
            heightInput.value = '';
        }
        if (errorElement) errorElement.textContent = '';
    }

    // Создать нового губернатора
    async createGovernor() {
        const heightInput = document.getElementById('governorHeightInput');
        const height = parseFloat(heightInput.value);

        if (!height || height <= 0) {
            heightInput.classList.add('is-invalid');
            document.getElementById('governorHeightError').textContent = 'Height must be greater than 0';
            return;
        }

        try {
            const response = await fetch('/api/humans', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ height: height })
            });

            if (response.ok) {
                const governor = await response.json();

                const modalElement = document.getElementById('governorModal');
                const modal = bootstrap.Modal.getInstance(modalElement);
                if (modal) {
                    modal.hide();
                }

                this.showOperationResult(`Governor created successfully! ID: ${governor.id}`, true);

                if (document.getElementById('cityModal').classList.contains('show')) {
                    await this.loadGovernorsForCityForm();
                }
            } else {
                const result = await response.json();
                this.showOperationResult(result.error || 'Error creating governor', false);
            }
        } catch (error) {
            this.showOperationResult('Error creating governor: ' + error.message, false);
        }
    }

    // Загрузить список губернаторов для формы города
    async loadGovernorsForCityForm() {
        try {
            const response = await fetch('/api/humans');
            if (!response.ok) throw new Error('Failed to load governors');

            const governors = await response.json();
            const select = document.getElementById('governorSelect');

            if (select) {
                select.innerHTML = '<option value="">-- Select Governor --</option>';
                governors.forEach(governor => {
                    const option = document.createElement('option');
                    option.value = governor.id;
                    option.textContent = `ID: ${governor.id}, Height: ${governor.height}m`;
                    select.appendChild(option);
                });
            }
        } catch (error) {
            console.error('Error loading governors:', error);
        }
    }

    // Отображение ошибок валидации
    displayValidationErrors(errors) {
        for (const [field, message] of Object.entries(errors)) {
            const errorElement = document.getElementById(field + 'Error');
            const inputElement = document.getElementById(field);

            if (errorElement && inputElement) {
                errorElement.textContent = message;
                inputElement.classList.add('is-invalid');
            }
        }
    }

    // Очистка ошибок
    clearErrors() {
        document.querySelectorAll('.is-invalid').forEach(el => {
            el.classList.remove('is-invalid');
        });
        document.querySelectorAll('.invalid-feedback').forEach(el => {
            el.textContent = '';
        });
    }

    // Редактировать город
    async editCity(id) {
        try {
            const response = await fetch(`${this.baseUrl}/${id}`);
            if (!response.ok) throw new Error('City not found');

            const cityData = await response.json();
            this.showCityForm(cityData);
        } catch (error) {
            this.showOperationResult('Error loading city: ' + error.message, false);
        }
    }

    // Удалить город
    deleteCity(id) {
        this.cityToDelete = id;
        const modal = new bootstrap.Modal(document.getElementById('deleteModal'));
        modal.show();
    }

    // Подтверждение удаления
    async confirmDelete() {
        if (!this.cityToDelete) return;

        try {
            this.isOwnUpdate = true;

            const response = await fetch(`${this.baseUrl}/${this.cityToDelete}`, {
                method: 'DELETE'
            });

            if (response.ok) {
                bootstrap.Modal.getInstance(document.getElementById('deleteModal')).hide();
                this.showOperationResult('City deleted successfully!', true);

                // Обновляем только таблицу
                await this.loadCities(0, true);
                this.notifyUpdate();
            } else {
                const result = await response.json();
                this.showOperationResult(result.error || 'Error deleting city', false);
            }
        } catch (error) {
            this.showOperationResult('Error deleting city: ' + error.message, false);
        } finally {
            this.cityToDelete = null;
        }
    }

    // Специальные операции
    async deleteByClimate() {
        const climate = document.getElementById('climateSelect').value;
        if (!climate) {
            this.showOperationResult('Please select a climate', false, true);
            return;
        }

        if (!confirm(`Are you sure you want to delete all cities with climate: ${climate}? This action cannot be undone!`)) {
            return;
        }

        try {
            this.isOwnUpdate = true;

            const response = await fetch(`${this.baseUrl}/special/delete-by-climate?climate=${climate}`, {
                method: 'POST'
            });
            const result = await response.json();

            this.showOperationResult(result.message, result.success, true);
            if (result.success) {
                // Обновляем только таблицу если мы на главной странице
                if (!document.querySelector('.special-operations')) {
                    setTimeout(async () => {
                        await this.loadCities(0, true);
                    }, 1000);
                }
            }
        } catch (error) {
            this.showOperationResult('Error: ' + error.message, false, true);
        }
    }

    async getAverageMeters() {
        try {
            const response = await fetch(`${this.baseUrl}/special/average-meters`);
            const result = await response.json();
            this.showOperationResult(result.message, result.success, true);
        } catch (error) {
            this.showOperationResult('Error: ' + error.message, false, true);
        }
    }

    async getUniqueCarCodes() {
        try {
            const response = await fetch(`${this.baseUrl}/special/unique-car-codes`);
            const result = await response.json();
            const codes = result.carCodes ? result.carCodes.join(', ') : 'None';
            this.showOperationResult(result.message + ': ' + codes, result.success, true);
        } catch (error) {
            this.showOperationResult('Error: ' + error.message, false, true);
        }
    }

    async calculateDistances() {
        try {
            const [areaResponse, populationResponse] = await Promise.all([
                fetch(`${this.baseUrl}/special/distance-to-max-area`),
                fetch(`${this.baseUrl}/special/distance-from-origin-to-max-population`)
            ]);

            const areaResult = await areaResponse.json();
            const populationResult = await populationResponse.json();

            let message = '';
            if (areaResult.success) {
                message += `<strong>Distance to city with max area:</strong> ${areaResult.distance.toFixed(2)} units<br>`;
            }
            if (populationResult.success) {
                message += `<strong>Distance from origin to city with max population:</strong> ${populationResult.distance.toFixed(2)} units`;
            }

            this.showOperationResult(message, areaResult.success && populationResult.success, true);
        } catch (error) {
            this.showOperationResult('Error calculating distances: ' + error.message, false, true);
        }
    }

    // Поиск и сортировка
    search() {
        this.searchTerm = document.getElementById('searchInput').value;
        this.loadCities(0); // Полная перезагрузка, так как меняется поисковый запрос
    }

    clearSearch() {
        this.searchTerm = '';
        document.getElementById('searchInput').value = '';
        this.loadCities(0); // Полная перезагрузка
    }

    sort(field) {
        this.sortDir = this.sortBy === field && this.sortDir === 'asc' ? 'desc' : 'asc';
        this.sortBy = field;
        this.loadCities(this.currentPage, true); // Обновляем только таблицу
    }

    // WebSocket для реальных обновлений
    connectWebSocket() {
        try {
            const socket = new SockJS('/ws');
            this.stompClient = Stomp.over(socket);

            this.stompClient.connect({}, (frame) => {
                console.log('WebSocket connected: ', frame);

                // Подписываемся на обновления городов
                this.stompClient.subscribe('/topic/city-updates', async (message) => {
                    try {
                        const data = JSON.parse(message.body);
                        console.log('WebSocket message received:', data);

                        if (data.type === 'city_updated') {
                            // Обновляем только таблицу, не всю страницу
                            await this.loadCities(0, true);
                            this.showOperationResult('City data was updated by another user', true);
                        }
                    } catch (e) {
                        console.error('Error processing WebSocket message:', e);
                    }
                });

            }, (error) => {
                console.log('WebSocket connection error: ', error);
                setTimeout(() => this.connectWebSocket(), 5000);
            });

        } catch (error) {
            console.log('WebSocket initialization error: ', error);
            setTimeout(() => this.connectWebSocket(), 5000);
        }
    }

    notifyUpdate() {
        if (this.stompClient && this.stompClient.connected) {
            try {
                this.stompClient.send("/app/city-update", {}, JSON.stringify({
                    type: 'city_updated',
                    timestamp: new Date().toISOString()
                }));
            } catch (error) {
                console.error('Error sending WebSocket message:', error);
            }
        }
    }

    // Вспомогательные методы
    showCityList() {
        this.loadCities();
    }

    showLoading() {
        document.getElementById('app-content').innerHTML = `
            <div class="text-center">
                <div class="spinner-border" role="status">
                    <span class="visually-hidden">Loading...</span>
                </div>
            </div>
        `;
    }

    showError(message) {
        document.getElementById('app-content').innerHTML = `
            <div class="alert alert-danger" role="alert">
                <i class="fas fa-exclamation-triangle"></i> ${message}
            </div>
            <button class="btn btn-primary" onclick="cityManager.showCityList()">
                Back to Cities
            </button>
        `;
    }

    showOperationResult(message, isSuccess, isSpecialOperation = false) {
        const resultDiv = isSpecialOperation ?
            document.getElementById('specialOperationResult') :
            document.getElementById('operationResult');

        if (resultDiv) {
            resultDiv.className = `operation-result ${isSuccess ? 'success' : 'error'}`;
            resultDiv.innerHTML = message;
            resultDiv.style.display = 'block';

            // Убираем автоматическое скрытие - теперь сообщение будет видно до следующего действия
            // setTimeout(() => {
            //     resultDiv.style.display = 'none';
            // }, 5000);
        }
    }

    // Метод для скрытия результатов (вызывается при новом действии)
    hideOperationResult(isSpecialOperation = false) {
        const resultDiv = isSpecialOperation ?
            document.getElementById('specialOperationResult') :
            document.getElementById('operationResult');

        if (resultDiv) {
            resultDiv.style.display = 'none';
        }
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    formatDateTimeLocal(dateTimeString) {
        if (!dateTimeString) return '';
        const date = new Date(dateTimeString);
        return date.toISOString().slice(0, 16);
    }
}