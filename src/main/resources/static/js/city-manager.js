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
                <!-- Table will be loaded via renderCityTableOnly -->
            </div>
        `;

        document.getElementById('app-content').innerHTML = html;
        this.renderCityTableOnly(data);
    }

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

        const tableContainer = document.querySelector('.table-container');
        if (tableContainer) {
            tableContainer.innerHTML = tableHtml;
        } else {
            this.renderCityList(data);
        }
    }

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

    showSpecialOperations() {
        const html = `
            <div class="d-flex justify-content-between align-items-center mb-4 fade-in">
                <h1><i class="fas fa-tools"></i> Special Operations</h1>
                <button class="btn btn-outline-secondary" onclick="cityManager.showCityList()">
                    <i class="fas fa-arrow-left"></i> Back to Cities
                </button>
            </div>

            <div class="row fade-in">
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

            <div class="fixed-bottom p-3" style="z-index: 1050;">
                <div id="specialOperationResult" class="operation-result" style="display: none; max-width: 500px; margin: 0 auto;"></div>
            </div>
        `;

        document.getElementById('app-content').innerHTML = html;
    }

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
                                <span class="detail-value">${city.coordinates.y.toFixed(2)}</span>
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

    async showCityForm(city = null) {
        const isEdit = city !== null;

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

                    <div class="form-section mb-4">
                        <h5><i class="fas fa-map-marker-alt"></i> Coordinates</h5>
                        <div class="row">
                            <div class="col-md-6">
                                <div class="mb-3">
                                    <label for="coordinatesX" class="form-label">X Coordinate (long)</label>
                                    <input type="number" step="1" class="form-control" id="coordinatesX"
                                           value="${isEdit && city.coordinates ? city.coordinates.x : '0'}" required>
                                    <small class="form-text text-muted">Integer number</small>
                                    <div class="invalid-feedback" id="coordinatesXError"></div>
                                </div>
                            </div>
                            <div class="col-md-6">
                                <div class="mb-3">
                                    <label for="coordinatesY" class="form-label">Y Coordinate (float)</label>
                                    <input type="number" step="0.01" class="form-control" id="coordinatesY"
                                           value="${isEdit && city.coordinates ? city.coordinates.y : '0.0'}"
                                           min="-958.99" required>
                                    <small class="form-text text-muted">Float number</small>
                                    <div class="invalid-feedback" id="coordinatesYError"></div>
                                </div>
                            </div>
                        </div>
                    </div>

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
                                    <label for="climate" class="form-label">Climate *</label>
                                    <select class="form-select" id="climate" required>
                                        <option value="">Select climate...</option>
                                        ${climates.map(climate => `
                                            <option value="${climate}" ${isEdit && city.climate === climate ? 'selected' : ''}>
                                                ${climate}
                                            </option>
                                        `).join('')}
                                    </select>
                                    <div class="invalid-feedback" id="climateError">Climate is required</div>
                                </div>
                            </div>
                            <div class="col-md-6">
                                <div class="mb-3">
                                    <label for="standardOfLiving" class="form-label">Standard of Living *</label>
                                    <select class="form-select" id="standardOfLiving" required>
                                        <option value="">Select standard of living...</option>
                                        <option value="HIGH" ${isEdit && city.standardOfLiving === 'HIGH' ? 'selected' : ''}>High</option>
                                        <option value="LOW" ${isEdit && city.standardOfLiving === 'LOW' ? 'selected' : ''}>Low</option>
                                        <option value="VERY_LOW" ${isEdit && city.standardOfLiving === 'VERY_LOW' ? 'selected' : ''}>Very Low</option>
                                    </select>
                                    <div class="invalid-feedback" id="standardOfLivingError">Standard of Living is required</div>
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
                                    <label for="governorSelect" class="form-label">Governor *</label>
                                    <select class="form-select" id="governorSelect" style="max-height: 200px; overflow-y: auto;" required>
                                        <option value="">-- Select Governor --</option>
                                        <!-- Список будет заполнен через JavaScript -->
                                    </select>
                                    <div class="invalid-feedback" id="governorError">Governor is required</div>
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

        setTimeout(() => {
            this.loadGovernorsForCityForm().then(() => {
                if (isEdit && city.governor && city.governor.id) {
                    const select = document.getElementById('governorSelect');
                    if (select) {
                        select.value = city.governor.id;
                    }
                }
            });
            this.setupFormValidation();
        }, 100);
    }

    async saveCity() {
        this.clearErrors();
        this.isOwnUpdate = true;

        // Собираем данные формы
        const formData = {
            name: document.getElementById('name').value.trim(),
            area: parseInt(document.getElementById('area').value),
            population: parseInt(document.getElementById('population').value),
            coordinates: {
                x: parseInt(document.getElementById('coordinatesX').value),
                y: parseFloat(document.getElementById('coordinatesY').value)
            }
        };

        // Проверяем обязательные поля
        const errors = [];

        if (!formData.name || formData.name.trim() === '') {
            errors.push('City name is required');
            this.showFieldError('name', 'City name is required');
        }

        if (!formData.area || formData.area <= 0) {
            errors.push('Area must be greater than 0');
            this.showFieldError('area', 'Area must be greater than 0');
        }

        if (!formData.population || formData.population <= 0) {
            errors.push('Population must be greater than 0');
            this.showFieldError('population', 'Population must be greater than 0');
        }

        // Проверка координат
        if (!formData.coordinates) {
            errors.push('Coordinates are required');
        } else {
            // X должно быть целым числом
            const xInt = parseInt(formData.coordinates.x);
            if (isNaN(xInt)) {
                errors.push('X coordinate must be an integer');
                this.showFieldError('coordinatesX', 'X coordinate must be an integer');
            } else {
                // Проверяем границы для X
                if (xInt > 554) {
                    errors.push('X coordinate cannot exceed 554');
                    this.showFieldError('coordinatesX', 'X coordinate cannot exceed 554');
                }
                formData.coordinates.x = xInt; // Сохраняем как целое число
            }

            // Y должно быть числом с плавающей точкой
            const yFloat = parseFloat(formData.coordinates.y);
            if (isNaN(yFloat)) {
                errors.push('Y coordinate must be a number');
                this.showFieldError('coordinatesY', 'Y coordinate must be a number');
            } else {
                // Проверяем границы для Y
                if (yFloat <= -959) {
                    errors.push('Y coordinate must be greater than -959');
                    this.showFieldError('coordinatesY', 'Y coordinate must be greater than -959');
                }
                formData.coordinates.y = yFloat; // Сохраняем как float
            }
        }

        // ПРОВЕРКА КЛИМАТА (ОБЯЗАТЕЛЬНОЕ ПОЛЕ)
        const climate = document.getElementById('climate').value;
        if (!climate) {
            errors.push('Climate is required');
            this.showFieldError('climate', 'Climate is required');
        } else {
            formData.climate = climate;
        }

        // ПРОВЕРКА СТАНДАРТА ЖИЗНИ (ОБЯЗАТЕЛЬНОЕ ПОЛЕ)
        const standardOfLiving = document.getElementById('standardOfLiving').value;
        if (!standardOfLiving) {
            errors.push('Standard of living is required');
            this.showFieldError('standardOfLiving', 'Standard of living is required');
        } else {
            formData.standardOfLiving = standardOfLiving;
        }

        // ПРОВЕРКА ГУБЕРНАТОРА (ОБЯЗАТЕЛЬНОЕ ПОЛЕ)
        const governorId = document.getElementById('governorSelect').value;
        if (!governorId) {
            errors.push('Governor is required');
            this.showFieldError('governorSelect', 'Governor is required');
        } else {
            formData.governor = { id: parseInt(governorId) };
        }

        // Если есть ошибки валидации, останавливаем
        if (errors.length > 0) {
            this.showCityValidationErrors(errors);
            return;
        }

        // Опциональные поля
        const capital = document.getElementById('capital').value;
        if (capital !== '') formData.capital = capital === 'true';

        const metersAboveSeaLevel = document.getElementById('metersAboveSeaLevel').value;
        if (metersAboveSeaLevel) {
            const meters = parseInt(metersAboveSeaLevel);
            if (!isNaN(meters) && meters > 0) {
                formData.metersAboveSeaLevel = meters;
            }
        }

        const carCode = document.getElementById('carCode').value;
        if (carCode) {
            const code = parseInt(carCode);
            if (!isNaN(code) && code > 0 && code <= 1000) {
                formData.carCode = code;
            }
        }

        const establishmentDate = document.getElementById('establishmentDate').value;
        if (establishmentDate) formData.establishmentDate = establishmentDate + ':00';

        const id = document.getElementById('cityId').value;
        const url = id ? `${this.baseUrl}/${id}` : this.baseUrl;
        const method = id ? 'PUT' : 'POST';

        try {
            const submitBtn = document.querySelector('#cityForm button[type="submit"]');
            const originalText = submitBtn.innerHTML;
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';

            const response = await fetch(url, {
                method: method,
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(formData)
            });

            const result = await response.json();

            submitBtn.disabled = false;
            submitBtn.innerHTML = originalText;

            if (response.ok) {
                bootstrap.Modal.getInstance(document.getElementById('cityModal')).hide();

                const message = id ? 'City updated successfully!' : 'City created successfully!';
                this.showOperationResult(message, true);

                await this.loadCities(0, true);
                this.notifyUpdate();
            } else {
                if (result.errors) {
                    this.displayValidationErrors(result.errors);
                    this.showCityFormError('Please fix errors in the form');
                } else {
                    this.handleCitySaveError(result.error || 'Error saving city');
                }
            }
        } catch (error) {
            const submitBtn = document.querySelector('#cityForm button[type="submit"]');
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.innerHTML = id ? '<i class="fas fa-save"></i> Update City' : '<i class="fas fa-save"></i> Create City';
            }

            this.showCityFormError('Network or server error: ' + error.message);
        }
    }

    validateCityForm(formData) {
        const errors = [];

        if (!formData.name || formData.name.trim() === '') {
            errors.push('City name is required');
        }

        if (!formData.area || formData.area <= 0) {
            errors.push('Area must be greater than 0');
        }

        if (!formData.population || formData.population <= 0) {
            errors.push('Population must be greater than 0');
        }

        if (!formData.coordinates) {
            errors.push('Coordinates are required');
        } else {
            if (formData.coordinates.x > 554) {
                errors.push('X coordinate cannot exceed 554');
            }
            if (formData.coordinates.y <= -959) {
                errors.push('Y coordinate must be greater than -959');
            }
        }

        const climate = document.getElementById('climate').value;
        const standardOfLiving = document.getElementById('standardOfLiving').value;

        if (climate && !['RAIN_FOREST', 'TROPICAL_SAVANNA', 'OCEANIC'].includes(climate)) {
            errors.push('Invalid climate type');
        }

        if (standardOfLiving && !['HIGH', 'LOW', 'VERY_LOW'].includes(standardOfLiving)) {
            errors.push('Invalid standard of living');
        }

        const carCodeInput = document.getElementById('carCode').value;
        if (carCodeInput) {
            const carCode = parseInt(carCodeInput);
            if (carCode <= 0 || carCode > 1000) {
                errors.push('Car code must be between 1 and 1000');
            }
        }

        return errors;
    }

    showCityValidationErrors(errors) {
        const errorContainer = document.createElement('div');
        errorContainer.className = 'alert alert-danger mt-3';
        errorContainer.innerHTML = `
            <h6><i class="fas fa-exclamation-triangle"></i> Validation errors:</h6>
            <ul class="mb-0 ps-3">
                ${errors.map(error => `<li>${error}</li>`).join('')}
            </ul>
        `;

        const oldError = document.querySelector('#cityForm .alert-danger');
        if (oldError) {
            oldError.remove();
        }

        const formButtons = document.querySelector('#cityForm .d-flex.justify-content-end');
        if (formButtons) {
            formButtons.parentNode.insertBefore(errorContainer, formButtons);
        } else {
            document.getElementById('cityForm').appendChild(errorContainer);
        }

        errorContainer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    showCityFormError(message) {
        const errorContainer = document.createElement('div');
        errorContainer.className = 'alert alert-danger mt-3';
        errorContainer.innerHTML = `
            <i class="fas fa-exclamation-triangle"></i> ${message}
        `;

        const oldError = document.querySelector('#cityForm .alert-danger');
        if (oldError) {
            oldError.remove();
        }

        const formButtons = document.querySelector('#cityForm .d-flex.justify-content-end');
        if (formButtons) {
            formButtons.parentNode.insertBefore(errorContainer, formButtons);
        } else {
            document.getElementById('cityForm').appendChild(errorContainer);
        }

        errorContainer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    handleCitySaveError(errorMessage) {
        let userMessage = errorMessage;

        if (errorMessage.includes('уже существует')) {
            if (errorMessage.includes('названием')) {
                const cityName = errorMessage.match(/'([^']+)'/)?.[1] || '';
                userMessage = `City with name "${cityName}" already exists. Please choose a different name.`;
            } else if (errorMessage.includes('Высота над уровнем моря')) {
                const height = errorMessage.match(/\d+/)?.[0] || '';
                userMessage = `Height above sea level ${height} m is already used by another city. Each city must have unique height.`;
            } else if (errorMessage.includes('Код автомобиля')) {
                const code = errorMessage.match(/\d+/)?.[0] || '';
                userMessage = `Car code ${code} is already used in this climate zone. Codes must be unique within climate.`;
            } else if (errorMessage.includes('губернатор')) {
                userMessage = 'This governor already manages another city. Governor can manage only one city.';
            }
        } else if (errorMessage.includes('Губернатор с ID')) {
            userMessage = 'Selected governor not found. Please select existing governor or create new one.';
        }

        this.showCityFormError(userMessage);
    }

    displayValidationErrors(errors) {
        for (const [field, message] of Object.entries(errors)) {
            const errorElement = document.getElementById(field + 'Error');
            const inputElement = document.getElementById(field);

            if (errorElement && inputElement) {
                errorElement.textContent = message;
                inputElement.classList.add('is-invalid');

                inputElement.addEventListener('input', () => {
                    inputElement.classList.remove('is-invalid');
                    errorElement.textContent = '';
                }, { once: true });
            }
        }

        this.showCityFormError('Please fix highlighted errors in the form');
    }

    clearErrors() {
        document.querySelectorAll('.is-invalid').forEach(el => {
            el.classList.remove('is-invalid');
        });

        document.querySelectorAll('.invalid-feedback').forEach(el => {
            el.textContent = '';
        });

        document.querySelectorAll('#cityForm .alert-danger').forEach(el => {
            el.remove();
        });
    }

    setupFormValidation() {
        const nameInput = document.getElementById('name');
        if (nameInput) {
            nameInput.addEventListener('blur', () => {
                if (!nameInput.value.trim()) {
                    this.showFieldError('name', 'City name is required');
                }
            });
        }

        const areaInput = document.getElementById('area');
        if (areaInput) {
            areaInput.addEventListener('blur', () => {
                const value = parseInt(areaInput.value);
                if (!value || value <= 0) {
                    this.showFieldError('area', 'Area must be greater than 0');
                }
            });
        }

        const populationInput = document.getElementById('population');
        if (populationInput) {
            populationInput.addEventListener('blur', () => {
                const value = parseInt(populationInput.value);
                if (!value || value <= 0) {
                    this.showFieldError('population', 'Population must be greater than 0');
                }
            });
        }

        const coordXInput = document.getElementById('coordinatesX');
        if (coordXInput) {
            coordXInput.addEventListener('blur', () => {
                const value = parseFloat(coordXInput.value);
                if (value > 554) {
                    this.showFieldError('coordinatesX', 'X coordinate cannot exceed 554');
                }
            });
        }

        const coordYInput = document.getElementById('coordinatesY');
        if (coordYInput) {
            coordYInput.addEventListener('blur', () => {
                const value = parseInt(coordYInput.value);
                if (value <= -959) {
                    this.showFieldError('coordinatesY', 'Y coordinate must be greater than -959');
                }
            });
        }

        const carCodeInput = document.getElementById('carCode');
        if (carCodeInput) {
            carCodeInput.addEventListener('blur', () => {
                const value = carCodeInput.value;
                if (value) {
                    const code = parseInt(value);
                    if (code <= 0 || code > 1000) {
                        this.showFieldError('carCode', 'Car code must be between 1 and 1000');
                    }
                }
            });
        }
    }

    showFieldError(fieldId, message) {
        const input = document.getElementById(fieldId);
        const errorElement = document.getElementById(fieldId + 'Error');

        if (input && errorElement) {
            input.classList.add('is-invalid');
            errorElement.textContent = message;
        }
    }

    showCreateGovernorModal() {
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

    deleteCity(id) {
        this.cityToDelete = id;
        const modal = new bootstrap.Modal(document.getElementById('deleteModal'));
        modal.show();
    }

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

    search() {
        this.searchTerm = document.getElementById('searchInput').value;
        this.loadCities(0);
    }

    clearSearch() {
        this.searchTerm = '';
        document.getElementById('searchInput').value = '';
        this.loadCities(0);
    }

    sort(field) {
        this.sortDir = this.sortBy === field && this.sortDir === 'asc' ? 'desc' : 'asc';
        this.sortBy = field;
        this.loadCities(this.currentPage, true);
    }

    connectWebSocket() {
        try {
            const socket = new SockJS('/ws');
            this.stompClient = Stomp.over(socket);

            this.stompClient.connect({}, (frame) => {
                console.log('WebSocket connected: ', frame);

                this.stompClient.subscribe('/topic/city-updates', async (message) => {
                    try {
                        const data = JSON.parse(message.body);
                        console.log('WebSocket message received:', data);

                        if (data.type === 'city_updated') {
                            await this.loadCities(0, true);
                            this.showOperationResult('City data was updated', true);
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

        if (!resultDiv) {
            const newResultDiv = document.createElement('div');
            newResultDiv.id = isSpecialOperation ? 'specialOperationResult' : 'operationResult';
            newResultDiv.className = `operation-result ${isSuccess ? 'success' : 'error'}`;
            newResultDiv.innerHTML = `
                <div class="alert ${isSuccess ? 'alert-success' : 'alert-danger'} alert-dismissible fade show" role="alert">
                    <i class="fas ${isSuccess ? 'fa-check-circle' : 'fa-exclamation-triangle'} me-2"></i>
                    ${message}
                    <button type="button" class="btn-close" onclick="this.parentElement.parentElement.style.display='none'"></button>
                </div>
            `;
            newResultDiv.style.display = 'block';
            document.getElementById('app-content').insertBefore(newResultDiv, document.getElementById('app-content').firstChild);
        } else {
            resultDiv.className = `operation-result ${isSuccess ? 'success' : 'error'}`;
            resultDiv.innerHTML = `
                <div class="alert ${isSuccess ? 'alert-success' : 'alert-danger'} alert-dismissible fade show" role="alert">
                    <i class="fas ${isSuccess ? 'fa-check-circle' : 'fa-exclamation-triangle'} me-2"></i>
                    ${message}
                    <button type="button" class="btn-close" onclick="this.parentElement.parentElement.style.display='none'"></button>
                </div>
            `;
            resultDiv.style.display = 'block';
        }

        if (isSuccess) {
            setTimeout(() => {
                if (resultDiv) {
                    resultDiv.style.display = 'none';
                }
            }, 5000);
        }
    }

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

    // Импорт через обычный метод (без MinIO)
    showImportSection() {
        this.clearImportResults();

        const html = `
            <div class="d-flex justify-content-between align-items-center mb-4 fade-in">
                <h1><i class="fas fa-file-import"></i> Import Cities</h1>
                <div>
                    <button class="btn btn-outline-primary me-2" onclick="cityManager.showImportHistory()">
                        <i class="fas fa-history"></i> Import History
                    </button>
                    <button class="btn btn-outline-secondary" onclick="cityManager.showCityList()">
                        <i class="fas fa-arrow-left"></i> Back to Cities
                    </button>
                </div>
            </div>

            <div class="row fade-in">
                <div class="col-md-8 mx-auto">
                    <div class="card">
                        <div class="card-header bg-primary text-white">
                            <i class="fas fa-file-csv"></i> Import Cities from CSV
                        </div>
                        <div class="card-body">
                            <p>Import cities from CSV file. File must follow the template format.</p>
                            
                            <div class="mb-4">
                                <h6><i class="fas fa-download"></i> Download Template</h6>
                                <p class="text-muted small">
                                    Download CSV template for correct file format.
                                </p>
                                <button class="btn btn-outline-primary" onclick="cityManager.downloadTemplate()">
                                    <i class="fas fa-download"></i> Download CSV Template
                                </button>
                            </div>

                            <hr>

                            <form id="importForm" enctype="multipart/form-data">
                                <div class="mb-3">
                                    <label for="csvFile" class="form-label">Select CSV File *</label>
                                    <input class="form-control" type="file" id="csvFile" accept=".csv" required>
                                    <div class="form-text">
                                        Only CSV files. Max size: 10MB
                                    </div>
                                </div>
                                
                                <div class="alert alert-warning">
                                    <h6><i class="fas fa-exclamation-triangle"></i> Important:</h6>
                                    <ul class="mb-0 small">
                                        <li><strong>Required fields:</strong> name, coordinates, area, population, climate, standard of living</li>
                                        <li><strong>Separator:</strong> semicolon (;)</li>
                                        <li><strong>Unique:</strong> city names, heights above sea level must be unique</li>
                                    </ul>
                                </div>

                                <div id="importProgressContainer" style="display: none;">
                                    <div class="mb-3">
                                        <div class="d-flex justify-content-between">
                                            <small>Import progress</small>
                                            <small id="importProgressPercent">0%</small>
                                        </div>
                                        <div class="progress" style="height: 10px;">
                                            <div id="importProgressBar" class="progress-bar progress-bar-striped progress-bar-animated" 
                                                 role="progressbar" style="width: 0%;"></div>
                                        </div>
                                        <div id="importProgressText" class="text-center text-muted small mt-1"></div>
                                    </div>
                                </div>

                                <div class="d-grid gap-2">
                                    <button type="submit" class="btn btn-success btn-lg" id="importButton">
                                        <i class="fas fa-upload"></i> Import Cities
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                </div>
            </div>

            <div class="mt-4" id="importResultContainer">
                <div id="importResult" style="display: none;"></div>
            </div>
        `;

        document.getElementById('app-content').innerHTML = html;

        const importForm = document.getElementById('importForm');
        if (importForm) {
            importForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.importCities();
            });
        }
    }

    clearImportResults() {
        const importResultDiv = document.getElementById('importResult');
        if (importResultDiv) {
            importResultDiv.innerHTML = '';
            importResultDiv.style.display = 'none';
        }
    }

    async importCities() {
        const fileInput = document.getElementById('csvFile');
        const file = fileInput.files[0];

        if (!file) {
            this.showImportResult('Please select CSV file', false);
            return;
        }

        if (!file.name.toLowerCase().endsWith('.csv')) {
            this.showImportResult('Only CSV files are supported', false);
            return;
        }

        this.showImportProgress(true);

        const formData = new FormData();
        formData.append('file', file);

        try {
            this.updateImportProgress(25, 'Uploading file...');

            const response = await fetch('/api/import/cities', {
                method: 'POST',
                body: formData
            });

            this.updateImportProgress(75, 'Processing data...');

            const result = await response.json();

            this.showImportProgress(false);

            // Корректная проверка успешности импорта
            if (result.success && result.importHistory && result.importHistory.status === 'COMPLETED') {
                this.handleSuccessfulImport(result);
            } else {
                this.handleFailedImport(result);
            }

        } catch (error) {
            this.showImportProgress(false);
            this.handleImportError(error);
        }
    }

    handleSuccessfulImport(result) {
        const importHistory = result.importHistory;

        let message = `
            <div class="alert alert-success">
                <div class="d-flex align-items-center">
                    <i class="fas fa-check-circle fa-2x me-3 text-success"></i>
                    <div>
                        <h5 class="mb-1">Import completed successfully</h5>
                        <p class="mb-0 text-muted">
                            ${new Date(importHistory.importDate).toLocaleString()}
                        </p>
                    </div>
                </div>
                <hr>
                
                <div class="row">
                    <div class="col-md-6">
                        <div class="mb-2">
                            <strong>File:</strong> ${this.escapeHtml(importHistory.filename)}
                        </div>
                        <div class="mb-2">
                            <strong>Status:</strong> 
                            <span class="badge bg-success">Success</span>
                        </div>
                    </div>
                    <div class="col-md-6">
                        <div class="mb-2">
                            <strong>Records processed:</strong> ${importHistory.recordsProcessed}
                        </div>
                        <div class="mb-2">
                            <strong>Cities imported:</strong> ${importHistory.recordsImported}
                        </div>
                    </div>
                </div>
                
                ${result.details ? `<p class="mt-2">${result.details}</p>` : ''}
                
                <div class="mt-3 d-flex gap-2">
                    <button class="btn btn-outline-primary btn-sm" 
                            onclick="cityManager.showImportDetails(${importHistory.id})">
                        <i class="fas fa-info-circle"></i> Details
                    </button>
                    <button class="btn btn-outline-success btn-sm" 
                            onclick="cityManager.loadCities(0, true)">
                        <i class="fas fa-eye"></i> Show imported cities
                    </button>
                </div>
            </div>
        `;

        this.showImportResult(message, true);

        document.getElementById('importForm').reset();

        setTimeout(() => {
            this.loadCities(0, true);
        }, 1000);
    }

    handleFailedImport(result) {
        const importHistory = result.importHistory;
        let message = '';

        if (importHistory && importHistory.recordsImported > 0) {
            const imported = importHistory.recordsImported;
            const total = importHistory.recordsProcessed;
            const skipped = total - imported;

            message = `
                <div class="alert alert-warning">
                    <div class="d-flex align-items-center">
                        <i class="fas fa-exclamation-triangle fa-2x me-3 text-warning"></i>
                        <div>
                            <h5 class="mb-1">Import completed with warnings</h5>
                            <p class="mb-0 text-muted">
                                ${new Date(importHistory.importDate).toLocaleString()}
                            </p>
                        </div>
                    </div>
                    <hr>
                    
                    <div class="row">
                        <div class="col-md-6">
                            <div class="mb-2">
                                <strong>File:</strong> ${this.escapeHtml(importHistory.filename)}
                            </div>
                            <div class="mb-2">
                                <strong>Status:</strong> 
                                <span class="badge bg-warning">Partial success</span>
                            </div>
                        </div>
                        <div class="col-md-6">
                            <div class="mb-2">
                                <strong>Total records:</strong> ${total}
                            </div>
                            <div class="mb-2">
                                <strong>Successfully imported:</strong> ${imported}
                            </div>
                            <div class="mb-2">
                                <strong>Skipped:</strong> ${skipped}
                            </div>
                        </div>
                    </div>
            `;

            if (result.validationErrors && result.validationErrors.length > 0) {
                message += `
                    <hr>
                    <h6>Errors found:</h6>
                    <div class="mt-2" style="max-height: 200px; overflow-y: auto;">
                        <ul class="mb-0 ps-3">
                            ${result.validationErrors.map(error => `
                                <li class="mb-1">
                                    <small>${this.escapeHtml(error)}</small>
                                </li>
                            `).join('')}
                        </ul>
                    </div>
                `;
            }

            message += `
                    <div class="mt-3 d-flex gap-2">
                        <button class="btn btn-outline-primary btn-sm" 
                                onclick="cityManager.showImportDetails(${importHistory.id})">
                            <i class="fas fa-info-circle"></i> Import details
                        </button>
                        <button class="btn btn-outline-success btn-sm" 
                                onclick="cityManager.loadCities(0, true)">
                            <i class="fas fa-eye"></i> Show imported cities
                        </button>
                    </div>
                </div>
            `;
        } else {
            message = `
                <div class="alert alert-danger">
                    <div class="d-flex align-items-center">
                        <i class="fas fa-times-circle fa-2x me-3 text-danger"></i>
                        <div>
                            <h5 class="mb-1">${result.message || 'Import failed'}</h5>
                        </div>
                    </div>
                    <hr>
            `;

            if (importHistory && importHistory.errorMessage) {
                message += `
                    <h6>Error reasons:</h6>
                    <div class="mt-2" style="max-height: 200px; overflow-y: auto;">
                        ${this.formatErrorMessages(importHistory.errorMessage)}
                    </div>
                `;
            } else if (result.error) {
                message += `
                    <p><strong>Error:</strong> ${this.escapeHtml(result.error)}</p>
                `;
            }

            message += `
                    <div class="mt-3">
                        <div class="alert alert-info">
                            <strong>Recommendations:</strong>
                            <ul class="mb-0 ps-3">
                                <li>Check that CSV file matches template</li>
                                <li>Ensure all required fields are filled</li>
                                <li>Check uniqueness of values (city names, heights, etc.)</li>
                            </ul>
                        </div>
                    </div>
                    
                    <div class="mt-3 d-flex gap-2">
                        <button class="btn btn-outline-secondary btn-sm" 
                                onclick="cityManager.downloadTemplate()">
                            <i class="fas fa-download"></i> Download CSV template
                        </button>
                        <button class="btn btn-outline-info btn-sm" 
                                onclick="cityManager.showImportSection()">
                            <i class="fas fa-redo"></i> Try again
                        </button>
                    </div>
                </div>
            `;
        }

        this.showImportResult(message, false);
    }

    handleImportError(error) {
        this.showImportResult(`
            <div class="alert alert-danger">
                <div class="d-flex align-items-center">
                    <i class="fas fa-wifi-slash fa-2x me-3 text-danger"></i>
                    <div>
                        <h5 class="mb-1">Connection error</h5>
                        <p class="mb-0"><strong>Network error:</strong> ${error.message}</p>
                    </div>
                </div>
                <hr>
                <p>Please check:</p>
                <ul>
                    <li>Internet connection</li>
                    <li>Server availability</li                    <li>File size</li>
                </ul>
                <div class="mt-3">
                    <button class="btn btn-outline-info btn-sm" 
                            onclick="cityManager.showImportSection()">
                        <i class="fas fa-redo"></i> Try again
                    </button>
                </div>
            </div>
        `, false);
    }

    showImportProgress(show) {
        const progressContainer = document.getElementById('importProgressContainer');
        const importButton = document.getElementById('importButton');

        if (progressContainer) {
            progressContainer.style.display = show ? 'block' : 'none';
        }

        if (importButton) {
            importButton.disabled = show;
            importButton.innerHTML = show ?
                '<i class="fas fa-spinner fa-spin"></i> Importing...' :
                '<i class="fas fa-upload"></i> Import Cities';
        }
    }

    updateImportProgress(percent, text) {
        const progressBar = document.getElementById('importProgressBar');
        const progressPercent = document.getElementById('importProgressPercent');
        const progressText = document.getElementById('importProgressText');

        if (progressBar) {
            progressBar.style.width = percent + '%';
        }

        if (progressPercent) {
            progressPercent.textContent = percent + '%';
        }

        if (progressText) {
            progressText.textContent = text;
        }
    }

    showImportResult(message, isSuccess) {
        const importResultDiv = document.getElementById('importResult');
        if (importResultDiv) {
            importResultDiv.innerHTML = message;
            importResultDiv.style.display = 'block';

            setTimeout(() => {
                importResultDiv.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 100);
        }
    }

    formatErrorMessages(errorMessage) {
        if (!errorMessage) return '<p>No additional error information</p>';

        const errors = errorMessage.split('; ').filter(err => err.trim() !== '');

        if (errors.length === 0) return `<p>${this.escapeHtml(errorMessage)}</p>`;

        let html = '<ul class="mb-0">';

        errors.forEach((error, index) => {
            let formattedError = this.escapeHtml(error);

            if (error.includes('Высота над уровнем моря')) {
                const match = error.match(/Высота над уровнем моря (\d+)/);
                if (match) {
                    formattedError = `<strong>Height uniqueness violation:</strong> Value ${match[1]} m is already used by another city. Each city must have unique height above sea level.`;
                }
            } else if (error.includes('Город с названием')) {
                formattedError = `<strong>Duplicate name:</strong> City with this name already exists in the system.`;
            } else if (error.includes('код автомобиля')) {
                formattedError = `<strong>Duplicate car code:</strong> This code is already used in this climate zone.`;
            } else if (error.includes('губернатор')) {
                formattedError = `<strong>Governor error:</strong> This governor already manages another city.`;
            }

            html += `<li class="mb-1">${formattedError}</li>`;
        });

        html += '</ul>';
        return html;
    }

    async showImportHistory(page = 0) {
        this.showLoading();

        try {
            const response = await fetch(`/api/import/history?page=${page}&size=10`);
            if (!response.ok) throw new Error('Failed to load import history');

            const data = await response.json();
            this.renderImportHistory(data);
        } catch (error) {
            this.showError('Error loading import history: ' + error.message);
        }
    }

    renderImportHistory(data) {
        const html = `
            <div class="d-flex justify-content-between align-items-center mb-4 fade-in">
                <h1><i class="fas fa-history"></i> Import History</h1>
                <div>
                    <button class="btn btn-outline-primary me-2" onclick="cityManager.showImportSection()">
                        <i class="fas fa-file-import"></i> New Import
                    </button>
                    <button class="btn btn-outline-secondary" onclick="cityManager.showCityList()">
                        <i class="fas fa-arrow-left"></i> Back to Cities
                    </button>
                </div>
            </div>

            <div class="table-container fade-in">
                <div class="table-responsive">
                    <table class="table table-striped table-hover">
                        <thead class="table-dark">
                            <tr>
                                <th>ID</th>
                                <th>Filename</th>
                                <th>Import Date</th>
                                <th>Status</th>
                                <th>Processed</th>
                                <th>Imported</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${data.importHistory && data.importHistory.length > 0 ?
            data.importHistory.map(history => this.renderImportHistoryRow(history)).join('') :
            `<tr>
                                    <td colspan="7" class="text-center text-muted py-4">
                                        <i class="fas fa-inbox fa-2x mb-2"></i><br>
                                        No import history found
                                    </td>
                                </tr>`
        }
                        </tbody>
                    </table>
                </div>
                ${this.renderImportHistoryPagination(data)}
            </div>
        `;

        document.getElementById('app-content').innerHTML = html;
    }

    renderImportHistoryRow(history) {
        const statusBadge = this.getImportStatusBadge(history.status);
        const importDate = new Date(history.importDate).toLocaleString();

        // Файл доступен только для УСПЕШНЫХ импортов (COMPLETED)
        const canDownload = history.status === 'COMPLETED' &&
            history.minioFilename; // Проверяем наличие имени файла

        const downloadButton = canDownload ? `
        <button class="btn btn-sm btn-outline-success ms-1" 
                onclick="cityManager.downloadImportFile(${history.id})"
                title="Download original file (${history.originalFilename})">
            <i class="fas fa-download"></i>
        </button>
    ` : '';

        return `
        <tr>
            <td>${history.id}</td>
            <td>${this.escapeHtml(history.originalFilename || history.filename)}</td>
            <td>${importDate}</td>
            <td>${statusBadge}</td>
            <td>${history.recordsProcessed || 0}</td>
            <td>${history.recordsImported || 0}</td>
            <td>
                <div class="btn-group">
                    <button class="btn btn-sm btn-outline-info" 
                            onclick="cityManager.showImportDetails(${history.id})">
                        <i class="fas fa-info-circle"></i> Details
                    </button>
                    ${downloadButton}
                </div>
            </td>
        </tr>
    `;
    }

    getImportStatusBadge(status) {
        const statusConfig = {
            'COMPLETED': {
                class: 'bg-success',
                text: 'Completed',
                icon: 'fa-check-circle',
                tooltip: 'Import completed successfully. File is available for download.'
            },
            'FAILED': {
                class: 'bg-danger',
                text: 'Failed',
                icon: 'fa-times-circle',
                tooltip: 'Import failed. File was rolled back and is not available.'
            },
            'IN_PROGRESS': {
                class: 'bg-warning',
                text: 'In Progress',
                icon: 'fa-spinner fa-spin',
                tooltip: 'Import is currently in progress.'
            }
        };

        const config = statusConfig[status] || {
            class: 'bg-secondary',
            text: status,
            icon: 'fa-question-circle',
            tooltip: 'Unknown status'
        };

        return `<span class="badge ${config.class}" title="${config.tooltip}">
                <i class="fas ${config.icon}"></i> ${config.text}
            </span>`;
    }

    renderImportHistoryPagination(data) {
        if (data.totalPages <= 1) return '';

        return `
            <nav aria-label="Import history pagination">
                <ul class="pagination justify-content-center">
                    <li class="page-item ${data.currentPage === 0 ? 'disabled' : ''}">
                        <a class="page-link" href="#" onclick="cityManager.showImportHistory(${data.currentPage - 1})">
                            <i class="fas fa-chevron-left"></i> Previous
                        </a>
                    </li>

                    ${Array.from({length: data.totalPages}, (_, i) => `
                        <li class="page-item ${i === data.currentPage ? 'active' : ''}">
                            <a class="page-link" href="#" onclick="cityManager.showImportHistory(${i})">
                                ${i + 1}
                            </a>
                        </li>
                    `).join('')}

                    <li class="page-item ${data.currentPage === data.totalPages - 1 ? 'disabled' : ''}">
                        <a class="page-link" href="#" onclick="cityManager.showImportHistory(${data.currentPage + 1})">
                            Next <i class="fas fa-chevron-right"></i>
                        </a>
                    </li>
                </ul>
            </nav>
        `;
    }

    async downloadImportFile(importId) {
        try {
            this.showOperationResult(`Starting download for import #${importId}...`, true, false);

            // Создаем временную ссылку для скачивания
            const downloadUrl = `/api/import/download/${importId}`;

            // Создаем невидимую ссылку для скачивания
            const a = document.createElement('a');
            a.href = downloadUrl;
            a.download = '';
            a.style.display = 'none';

            // Добавляем обработчик для отслеживания завершения скачивания
            a.onclick = () => {
                setTimeout(() => {
                    this.showOperationResult('Download started successfully', true, false);
                }, 100);
            };

            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);

        } catch (error) {
            this.showOperationResult(`Download error: ${error.message}`, false, false);
        }
    }

    async showImportDetails(importId) {
        try {
            // Сначала получаем информацию о файле
            const fileInfoResponse = await fetch(`/api/import/file-info/${importId}`);
            const fileInfo = await fileInfoResponse.json();

            // Получаем детали импорта
            const response = await fetch(`/api/import/history/${importId}`);
            if (!response.ok) throw new Error('Failed to load import details');

            const data = await response.json();
            this.renderImportDetails(data.importHistory, fileInfo);
        } catch (error) {
            this.showOperationResult('Error loading import details: ' + error.message, false);
        }
    }

    renderImportDetails(importHistory, fileInfo) {
        // Определяем, доступен ли файл для скачивания
        const canDownload = importHistory.status === 'COMPLETED' &&
            fileInfo.success &&
            fileInfo.fileExists;

        const fileInfoSection = canDownload ? `
        <div class="card mt-3">
            <div class="card-header">
                <i class="fas fa-file"></i> File Information
            </div>
            <div class="card-body">
                <div class="row">
                    <div class="col-md-6">
                        <div class="mb-2">
                            <strong>Original filename:</strong><br>
                            <code>${this.escapeHtml(importHistory.originalFilename)}</code>
                        </div>
                        <div class="mb-2">
                            <strong>Storage filename:</strong><br>
                            <small class="text-muted">${this.escapeHtml(importHistory.minioFilename)}</small>
                        </div>
                    </div>
                    <div class="col-md-6">
                        <div class="mb-2">
                            <strong>File size:</strong><br>
                            ${importHistory.getFormattedFileSize ? importHistory.getFormattedFileSize() : 'N/A'}
                        </div>
                        <div class="mt-3">
                            <button class="btn btn-success" 
                                    onclick="cityManager.downloadImportFile(${importHistory.id})">
                                <i class="fas fa-download"></i> Download Original File
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
        ` : `
        <div class="alert alert-info mt-3">
            <i class="fas fa-info-circle"></i> 
            ${importHistory.status === 'COMPLETED' ?
                'Original file is not available for download' :
                'File is not available for failed imports (rolled back during transaction)'}
        </div>
        `;

            const html = `
        <div class="modal fade" id="importDetailsModal" tabindex="-1">
            <div class="modal-dialog modal-lg">
                <div class="modal-content">
                    <div class="modal-header">
                        <h5 class="modal-title">
                            <i class="fas fa-info-circle"></i> Import Details - ${this.escapeHtml(importHistory.filename)}
                        </h5>
                        <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                    </div>
                    <div class="modal-body">
                        <div class="row">
                            <div class="col-md-6">
                                <div class="mb-3">
                                    <strong>Import ID:</strong> ${importHistory.id}
                                </div>
                                <div class="mb-3">
                                    <strong>Status:</strong> ${this.getImportStatusBadge(importHistory.status)}
                                </div>
                                <div class="mb-3">
                                    <strong>Import Date:</strong> ${new Date(importHistory.importDate).toLocaleString()}
                                </div>
                            </div>
                            <div class="col-md-6">
                                <div class="mb-3">
                                    <strong>Records Processed:</strong> ${importHistory.recordsProcessed || 0}
                                </div>
                                <div class="mb-3">
                                    <strong>Records Imported:</strong> ${importHistory.recordsImported || 0}
                                </div>
                                <div class="mb-3">
                                    <strong>Success Rate:</strong> 
                                    ${importHistory.recordsProcessed > 0 ?
                Math.round((importHistory.recordsImported / importHistory.recordsProcessed) * 100) + '%' :
                'N/A'}
                                </div>
                            </div>
                        </div>
                        
                        ${fileInfoSection}
                        
                        ${importHistory.errorMessage ? `
                            <div class="alert ${importHistory.status === 'FAILED' ? 'alert-danger' : 'alert-warning'} mt-3">
                                <h6><i class="fas fa-exclamation-circle"></i> 
                                    ${importHistory.status === 'FAILED' ? 'Error Messages' : 'Validation Warnings'}
                                </h6>
                                <div style="max-height: 200px; overflow-y: auto; font-size: 0.9rem;">
                                    ${this.formatErrorMessages(importHistory.errorMessage)}
                                </div>
                            </div>
                        ` : ''}
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                            <i class="fas fa-times"></i> Close
                        </button>
                    </div>
                </div>
            </div>
        </div>
        `;

        document.body.insertAdjacentHTML('beforeend', html);
        const modal = new bootstrap.Modal(document.getElementById('importDetailsModal'));
        modal.show();

        document.getElementById('importDetailsModal').addEventListener('hidden.bs.modal', function () {
            this.remove();
        });
    }

    async downloadTemplate() {
        try {
            this.showOperationResult('Downloading template...', true);

            const response = await fetch('/api/import/template');
            if (!response.ok) throw new Error('Failed to download template');

            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'city_import_template.csv';
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);

            this.showOperationResult('Template downloaded successfully!', true);
        } catch (error) {
            this.showOperationResult('Error downloading template: ' + error.message, false);
        }
    }

    // Импорт через MinIO (с транзакциями)
    showImportSectionMinio() {
        this.clearImportResultsMinio();

        const html = `
        <div class="d-flex justify-content-between align-items-center mb-4 fade-in">
            <h1><i class="fas fa-file-import"></i> Import Cities (MinIO + Transaction)</h1>
            <div>
                <button class="btn btn-outline-primary me-2" onclick="cityManager.showImportHistory()">
                    <i class="fas fa-history"></i> Import History
                </button>
                <button class="btn btn-outline-info me-2" onclick="cityManager.showImportSection()">
                    <i class="fas fa-file-csv"></i> Regular Import
                </button>
                <button class="btn btn-outline-secondary" onclick="cityManager.showCityList()">
                    <i class="fas fa-arrow-left"></i> Back to Cities
                </button>
            </div>
        </div>

        <div class="row fade-in">
            <div class="col-md-8 mx-auto">
                <div class="card">
                    <div class="card-header bg-success text-white">
                        <i class="fas fa-database"></i> Import with Distributed Transaction
                    </div>
                    <div class="card-body">
                        <div class="alert alert-info">
                            <h6><i class="fas fa-info-circle"></i> This import uses:</h6>
                            <ul class="mb-0">
                                <li><strong>Two-Phase Commit</strong> (2PC) for atomic transactions</li>
                                <li><strong>MinIO Storage</strong> for file persistence</li>
                                <li><strong>Database + File Storage</strong> in single transaction</li>
                            </ul>
                        </div>
                        
                        <div class="mb-4">
                            <h6><i class="fas fa-download"></i> Download Template</h6>
                            <p class="text-muted small">
                                Download CSV template for correct file format.
                            </p>
                            <button class="btn btn-outline-primary" onclick="cityManager.downloadTemplate()">
                                <i class="fas fa-download"></i> Download CSV Template
                            </button>
                        </div>

                        <hr>

                        <form id="importFormMinio" enctype="multipart/form-data">
                            <div class="mb-3">
                                <label for="csvFileMinio" class="form-label">Select CSV File *</label>
                                <input class="form-control" type="file" id="csvFileMinio" accept=".csv" required>
                                <div class="form-text">
                                    Only CSV files. Max size: 50MB
                                </div>
                            </div>
                            
                            <div class="alert alert-warning">
                                <h6><i class="fas fa-exclamation-triangle"></i> Transaction Details:</h6>
                                <ul class="mb-0 small">
                                    <li><strong>Atomic operation:</strong> If import fails, file will be deleted from MinIO</li>
                                    <li><strong>File storage:</strong> Original file saved to MinIO for download</li>
                                    <li><strong>Data consistency:</strong> Either all operations succeed or none</li>
                                </ul>
                            </div>

                            <div id="importProgressContainerMinio" style="display: none;">
                                <div class="mb-3">
                                    <div class="d-flex justify-content-between">
                                        <small>Transaction progress</small>
                                        <small id="importProgressPercentMinio">0%</small>
                                    </div>
                                    <div class="progress" style="height: 10px;">
                                        <div id="importProgressBarMinio" class="progress-bar progress-bar-striped progress-bar-animated bg-success" 
                                             role="progressbar" style="width: 0%;"></div>
                                    </div>
                                    <div id="importProgressTextMinio" class="text-center text-muted small mt-1"></div>
                                </div>
                            </div>

                            <div class="d-grid gap-2">
                                <button type="submit" class="btn btn-success btn-lg" id="importButtonMinio">
                                    <i class="fas fa-upload"></i> Import with 2PC Transaction
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        </div>

        <div class="mt-4" id="importResultContainerMinio">
            <div id="importResultMinio" style="display: none;"></div>
        </div>
    `;

        document.getElementById('app-content').innerHTML = html;

        const importForm = document.getElementById('importFormMinio');
        if (importForm) {
            importForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.importCitiesMinio();
            });
        }
    }

    async importCitiesMinio() {
        const fileInput = document.getElementById('csvFileMinio');
        const file = fileInput.files[0];

        if (!file) {
            this.showImportResultMinio('Please select CSV file', false);
            return;
        }

        if (!file.name.toLowerCase().endsWith('.csv')) {
            this.showImportResultMinio('Only CSV files are supported', false);
            return;
        }

        this.showImportProgressMinio(true);

        const formData = new FormData();
        formData.append('file', file);

        try {
            this.updateImportProgressMinio(10, 'Starting distributed transaction...');

            const response = await fetch('/api/import/transactional', {
                method: 'POST',
                body: formData
            });

            this.updateImportProgressMinio(60, 'Processing transaction...');

            const result = await response.json();

            this.showImportProgressMinio(false);

            // Корректная проверка успешности импорта
            if (result.success && result.status === 'COMPLETED') {
                this.handleSuccessfulImportMinio(result);
            } else {
                this.handleFailedImportMinio(result);
            }

        } catch (error) {
            this.showImportProgressMinio(false);
            this.handleImportErrorMinio(error);
        }
    }

    handleSuccessfulImportMinio(result) {
        let message = `
        <div class="alert alert-success">
            <div class="d-flex align-items-center">
                <i class="fas fa-check-circle fa-2x me-3 text-success"></i>
                <div>
                    <h5 class="mb-1">Distributed Transaction Completed Successfully</h5>
                    <p class="mb-0 text-muted">
                        ${new Date().toLocaleString()}
                    </p>
                </div>
            </div>
            <hr>
            
            <div class="row">
                <div class="col-md-6">
                    <div class="mb-2">
                        <strong>Import ID:</strong> ${result.importId}
                    </div>
                    <div class="mb-2">
                        <strong>Status:</strong> 
                        <span class="badge bg-success">${result.status || 'COMPLETED'}</span>
                    </div>
                    <div class="mb-2">
                        <strong>Transaction:</strong> 
                        <span class="badge bg-info">2PC Committed</span>
                    </div>
                </div>
                <div class="col-md-6">
                    <div class="mb-2">
                        <strong>Records processed:</strong> ${result.processed || 0}
                    </div>
                    <div class="mb-2">
                        <strong>Cities imported:</strong> ${result.imported || 0}
                    </div>
                    <div class="mb-2">
                        <strong>File stored:</strong> ${result.minioFile ? 'Yes' : 'No'}
                    </div>
                </div>
            </div>
            
            <div class="mt-3">
                <div class="alert alert-info">
                    <h6><i class="fas fa-database"></i> Transaction Components:</h6>
                    <ul class="mb-0">
                        <li>✅ Database: Cities imported successfully</li>
                        <li>✅ MinIO: File saved for download</li>
                        <li>✅ Transaction: All-or-nothing completed</li>
                    </ul>
                </div>
            </div>
            
            <div class="mt-3 d-flex gap-2">
                <button class="btn btn-outline-primary btn-sm" 
                        onclick="cityManager.showImportDetails(${result.importId})">
                    <i class="fas fa-info-circle"></i> Transaction Details
                </button>
                ${result.minioFile ? `
                <button class="btn btn-outline-success btn-sm" 
                        onclick="cityManager.showFileInfo(${result.importId})">
                    <i class="fas fa-download"></i> Download File
                </button>
                ` : ''}
                <button class="btn btn-outline-info btn-sm" 
                        onclick="cityManager.loadCities(0, true)">
                    <i class="fas fa-eye"></i> View Imported Cities
                </button>
            </div>
        </div>
    `;

        this.showImportResultMinio(message, true);
        document.getElementById('importFormMinio').reset();

        setTimeout(() => {
            this.loadCities(0, true);
        }, 1000);
    }

    handleFailedImportMinio(result) {
        // Определяем тип ошибки
        const isPartialSuccess = result.imported && result.imported > 0;
        const hasFile = result.minioFile;

        let message = '';

        if (isPartialSuccess) {
            // Частичный успех
            message = `
                <div class="alert alert-warning">
                    <div class="d-flex align-items-center">
                        <i class="fas fa-exclamation-triangle fa-2x me-3 text-warning"></i>
                        <div>
                            <h5 class="mb-1">Import Partially Completed</h5>
                            <p class="mb-0 text-muted">
                                ${new Date().toLocaleString()}
                            </p>
                        </div>
                    </div>
                    <hr>
                    
                    <div class="row">
                        <div class="col-md-6">
                            <div class="mb-2">
                                <strong>Status:</strong> 
                                <span class="badge bg-warning">${result.status || 'FAILED'}</span>
                            </div>
                            <div class="mb-2">
                                <strong>Import ID:</strong> ${result.importId || 'N/A'}
                            </div>
                            <div class="mb-2">
                                <strong>Transaction:</strong> 
                                <span class="badge bg-danger">Rolled Back</span>
                            </div>
                        </div>
                        <div class="col-md-6">
                            <div class="mb-2">
                                <strong>Records processed:</strong> ${result.processed || 0}
                            </div>
                            <div class="mb-2">
                                <strong>Cities imported:</strong> ${result.imported || 0}
                            </div>
                            <div class="mb-2">
                                <strong>File stored:</strong> ${hasFile ? 'Yes (but deleted during rollback)' : 'No'}
                            </div>
                        </div>
                    </div>
                    
                    ${result.message ? `
                        <div class="mt-3">
                            <h6>Error Details:</h6>
                            <div class="alert alert-danger small">
                                ${result.message}
                            </div>
                        </div>
                    ` : ''}
                    
                    <div class="mt-3">
                        <div class="alert alert-info">
                            <h6><i class="fas fa-info-circle"></i> What happened:</h6>
                            <ul class="mb-0">
                                <li>✅ Database: Partial data was imported but rolled back</li>
                                <li>✅ MinIO: File was ${hasFile ? 'deleted' : 'not uploaded'}</li>
                                <li>✅ Consistency: System returned to original state</li>
                            </ul>
                        </div>
                    </div>
                    
                    <div class="mt-3 d-flex gap-2">
                        <button class="btn btn-outline-secondary btn-sm" 
                                onclick="cityManager.downloadTemplate()">
                            <i class="fas fa-download"></i> Download CSV template
                        </button>
                        <button class="btn btn-outline-info btn-sm" 
                                onclick="cityManager.showImportSectionMinio()">
                            <i class="fas fa-redo"></i> Try again
                        </button>
                    </div>
                </div>
            `;
        } else {
            // Полный провал
            message = `
                <div class="alert alert-danger">
                    <div class="d-flex align-items-center">
                        <i class="fas fa-times-circle fa-2x me-3 text-danger"></i>
                        <div>
                            <h5 class="mb-1">Import Failed</h5>
                            <p class="mb-0 text-muted">
                                ${new Date().toLocaleString()}
                            </p>
                        </div>
                    </div>
                    <hr>
                    
                    <div class="row">
                        <div class="col-md-6">
                            <div class="mb-2">
                                <strong>Status:</strong> 
                                <span class="badge bg-danger">${result.status || 'FAILED'}</span>
                            </div>
                            <div class="mb-2">
                                <strong>Import ID:</strong> ${result.importId || 'N/A'}
                            </div>
                        </div>
                        <div class="col-md-6">
                            <div class="mb-2">
                                <strong>Transaction:</strong> 
                                <span class="badge bg-danger">${result.transaction || 'rolled-back'}</span>
                            </div>
                            <div class="mb-2">
                                <strong>File stored:</strong> No (rolled back)
                            </div>
                        </div>
                    </div>
                    
                    <div class="mt-3">
                        <h6>Error:</h6>
                        <div class="alert alert-danger small">
                            ${result.message || 'Unknown error occurred'}
                        </div>
                    </div>
                    
                    ${result.error ? `
                        <div class="mt-3">
                            <h6>Technical Details:</h6>
                            <pre class="bg-dark text-light p-2 rounded" style="font-size: 0.8rem;">
${JSON.stringify(result.error, null, 2)}
                            </pre>
                        </div>
                    ` : ''}
                    
                    <div class="mt-3">
                        <div class="alert alert-warning">
                            <h6><i class="fas fa-database"></i> Transaction Rollback Results:</h6>
                            <ul class="mb-0">
                                <li>✅ Database: No cities created</li>
                                <li>✅ MinIO: File deleted if uploaded</li>
                                <li>✅ Cleanup: No partial data left</li>
                            </ul>
                        </div>
                    </div>
                    
                    <div class="mt-3 d-flex gap-2">
                        <button class="btn btn-outline-secondary btn-sm" 
                                onclick="cityManager.downloadTemplate()">
                            <i class="fas fa-download"></i> Download CSV template
                        </button>
                        <button class="btn btn-outline-info btn-sm" 
                                onclick="cityManager.showImportSectionMinio()">
                            <i class="fas fa-redo"></i> Try again
                        </button>
                    </div>
                </div>
            `;
        }

        this.showImportResultMinio(message, false);
    }

    handleImportErrorMinio(error) {
        this.showImportResultMinio(`
        <div class="alert alert-danger">
            <div class="d-flex align-items-center">
                <i class="fas fa-wifi-slash fa-2x me-3 text-danger"></i>
                <div>
                    <h5 class="mb-1">Transaction Connection Error</h5>
                    <p class="mb-0"><strong>Network error:</strong> ${error.message}</p>
                </div>
            </div>
            <hr>
            <p>The distributed transaction could not be completed due to:</p>
            <ul>
                <li>Database connection failure</li>
                <li>MinIO storage unreachable</li>
                <li>Network timeout</li>
            </ul>
            <div class="alert alert-info">
                <strong>Note:</strong> Transaction was rolled back automatically.
            </div>
            <div class="mt-3">
                <button class="btn btn-outline-info btn-sm" 
                        onclick="cityManager.showImportSectionMinio()">
                    <i class="fas fa-redo"></i> Try again
                </button>
            </div>
        </div>
    `, false);
    }

    showImportProgressMinio(show) {
        const progressContainer = document.getElementById('importProgressContainerMinio');
        const importButton = document.getElementById('importButtonMinio');

        if (progressContainer) {
            progressContainer.style.display = show ? 'block' : 'none';
        }

        if (importButton) {
            importButton.disabled = show;
            importButton.innerHTML = show ?
                '<i class="fas fa-spinner fa-spin"></i> Processing Transaction...' :
                '<i class="fas fa-upload"></i> Import with 2PC Transaction';
        }
    }

    updateImportProgressMinio(percent, text) {
        const progressBar = document.getElementById('importProgressBarMinio');
        const progressPercent = document.getElementById('importProgressPercentMinio');
        const progressText = document.getElementById('importProgressTextMinio');

        if (progressBar) {
            progressBar.style.width = percent + '%';
        }

        if (progressPercent) {
            progressPercent.textContent = percent + '%';
        }

        if (progressText) {
            progressText.textContent = text;
        }
    }

    showImportResultMinio(message, isSuccess) {
        const importResultDiv = document.getElementById('importResultMinio');
        if (importResultDiv) {
            importResultDiv.innerHTML = message;
            importResultDiv.style.display = 'block';

            setTimeout(() => {
                importResultDiv.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 100);
        }
    }

    clearImportResultsMinio() {
        const importResultDiv = document.getElementById('importResultMinio');
        if (importResultDiv) {
            importResultDiv.innerHTML = '';
            importResultDiv.style.display = 'none';
        }
    }

    async showFileInfo(importId) {
        try {
            const response = await fetch(`/api/import/file-info/${importId}`);
            const result = await response.json();

            if (result.success) {
                let message = `
                <div class="alert alert-info">
                    <h6><i class="fas fa-file"></i> File Information</h6>
                    <div class="row">
                        <div class="col-md-6">
                            <div class="mb-2">
                                <strong>Original name:</strong><br>
                                ${result.originalFilename}
                            </div>
                            <div class="mb-2">
                                <strong>Storage name:</strong><br>
                                <small class="text-muted">${result.minioFilename}</small>
                            </div>
                        </div>
                        <div class="col-md-6">
                            <div class="mb-2">
                                <strong>Size:</strong><br>
                                ${result.formattedFileSize}
                            </div>
                            <div class="mb-2">
                                <strong>Status:</strong><br>
                                <span class="badge ${result.fileExists ? 'bg-success' : 'bg-danger'}">
                                    ${result.fileExists ? 'Available' : 'Not Available'}
                                </span>
                            </div>
                        </div>
                    </div>
                    ${result.fileExists ? `
                        <div class="mt-3">
                            <a href="/api/import/download/${importId}" 
                               class="btn btn-success"
                               download="${result.originalFilename}">
                                <i class="fas fa-download"></i> Download File
                            </a>
                        </div>
                    ` : ''}
                </div>
            `;

                this.showImportResultMinio(message, true);
            } else {
                this.showImportResultMinio(`Error: ${result.message}`, false);
            }
        } catch (error) {
            this.showImportResultMinio(`Error getting file info: ${error.message}`, false);
        }
    }

    // Тестовые сценарии
    showTransactionDemo() {
        const html = `
        <div class="d-flex justify-content-between align-items-center mb-4 fade-in">
            <h1><i class="fas fa-vial"></i> Test Scenarios</h1>
            <div>
                <button class="btn btn-outline-secondary" onclick="cityManager.showCityList()">
                    <i class="fas fa-arrow-left"></i> Back to Cities
                </button>
            </div>
        </div>

        <div class="row">
            <div class="col-md-4">
                <div class="card mb-4">
                    <div class="card-header bg-info text-white">
                        <i class="fas fa-cogs"></i> Simulation Control
                    </div>
                    <div class="card-body">
                        <div class="mb-3">
                            <h6>Current Status:</h6>
                            <div id="simulationStatus" class="alert alert-secondary">
                                <i class="fas fa-spinner fa-spin"></i> Loading...
                            </div>
                        </div>
                        
                        <button class="btn btn-outline-primary w-100 mb-2" onclick="cityManager.updateSimulationStatus()">
                            <i class="fas fa-sync-alt"></i> Refresh Status
                        </button>
                        
                        <button class="btn btn-outline-danger w-100" onclick="cityManager.resetSimulation()">
                            <i class="fas fa-undo"></i> Reset All Simulations
                        </button>
                    </div>
                </div>
            </div>
            
            <div class="col-md-8">
                <div class="card mb-4">
                    <div class="card-header bg-success text-white">
                        <i class="fas fa-upload"></i> Import with Transaction Tests
                    </div>
                    <div class="card-body">
                        <div class="mb-3">
                            <label for="demoFile" class="form-label">Select CSV File</label>
                            <input type="file" class="form-control" id="demoFile" accept=".csv">
                        </div>
                        
                        <div class="mb-3">
                            <label class="form-label">Test Scenario</label>
                            <select class="form-select" id="testScenario">
                                <option value="normal">Normal Operation (No Failure)</option>
                                <option value="minio-failure">MinIO Storage Failure</option>
                                <option value="db-failure">Database Failure</option>
                                <option value="business-error">Business Logic Error</option>
                            </select>
                        </div>
                        
                        <div class="alert alert-warning small">
                            <i class="fas fa-exclamation-triangle"></i>
                            <strong>Note:</strong> For failure tests, the import will fail but transaction will roll back properly.
                        </div>
                        
                        <button class="btn btn-success w-100" onclick="cityManager.runDemoImport()">
                            <i class="fas fa-play"></i> Run Import with Selected Scenario
                        </button>
                    </div>
                </div>
                
                <div id="demoResult"></div>
            </div>
        </div>
        
        <div class="row mt-4">
            <div class="col-12">
                <div class="card">
                    <div class="card-header bg-primary text-white">
                        <i class="fas fa-chalkboard-teacher"></i> Demonstration Guide
                    </div>
                    <div class="card-body">
                        <h5>How to demonstrate distributed transactions:</h5>
                        
                        <div class="row">
                            <div class="col-md-6">
                                <div class="card mb-3">
                                    <div class="card-body">
                                        <h6><span class="badge bg-success">1</span> Normal Operation</h6>
                                        <p>Select "Normal Operation" and run import. Show that:</p>
                                        <ul class="small">
                                            <li>File saved to MinIO</li>
                                            <li>Data saved to Database</li>
                                            <li>Transaction committed</li>
                                        </ul>
                                    </div>
                                </div>
                            </div>
                            
                            <div class="col-md-6">
                                <div class="card mb-3">
                                    <div class="card-body">
                                        <h6><span class="badge bg-danger">2</span> MinIO Failure</h6>
                                        <p>Select "MinIO Storage Failure". Show that:</p>
                                        <ul class="small">
                                            <li>Import fails immediately</li>
                                            <li>Nothing saved to Database</li>
                                            <li>Transaction rolled back</li>
                                        </ul>
                                    </div>
                                </div>
                            </div>
                        </div>
                        
                        <div class="row">
                            <div class="col-md-6">
                                <div class="card mb-3">
                                    <div class="card-body">
                                        <h6><span class="badge bg-warning">3</span> Database Failure</h6>
                                        <p>Select "Database Failure". Show that:</p>
                                        <ul class="small">
                                            <li>File uploaded to MinIO</li>
                                            <li>Database operation fails</li>
                                            <li>File deleted from MinIO (rollback)</li>
                                        </ul>
                                    </div>
                                </div>
                            </div>
                            
                            <div class="col-md-6">
                                <div class="card mb-3">
                                    <div class="card-body">
                                        <h6><span class="badge bg-info">4</span> Business Logic Error</h6>
                                        <p>Select "Business Logic Error". Show that:</p>
                                        <ul class="small">
                                            <li>Both MinIO and DB operations succeed</li>
                                            <li>Error occurs between operations</li>
                                            <li>Both systems rolled back</li>
                                        </ul>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;

        document.getElementById('app-content').innerHTML = html;
        this.updateSimulationStatus();
    }

    async updateSimulationStatus() {
        try {
            const response = await fetch('/api/import/simulation/status');
            const result = await response.json();

            const statusDiv = document.getElementById('simulationStatus');
            if (statusDiv && result.success) {
                statusDiv.innerHTML = `
                <i class="fas fa-check-circle text-success"></i>
                <strong>Status:</strong> ${result.simulationStatus}
                <br><small class="text-muted">Updated: ${new Date().toLocaleTimeString()}</small>
            `;
                statusDiv.className = 'alert alert-success';
            }
        } catch (error) {
            const statusDiv = document.getElementById('simulationStatus');
            if (statusDiv) {
                statusDiv.innerHTML = `
                <i class="fas fa-times-circle text-danger"></i>
                <strong>Error:</strong> ${error.message}
            `;
                statusDiv.className = 'alert alert-danger';
            }
        }
    }

    async resetSimulation() {
        try {
            const response = await fetch('/api/import/simulation/reset', { method: 'POST' });
            const result = await response.json();

            if (result.success) {
                this.showDemoResult(`
                <div class="alert alert-success">
                    <i class="fas fa-check-circle"></i> Simulation reset successfully
                </div>
            `);
                this.updateSimulationStatus();
            }
        } catch (error) {
            this.showDemoResult(`
            <div class="alert alert-danger">
                <i class="fas fa-times-circle"></i> Error resetting simulation: ${error.message}
            </div>
        `);
        }
    }

    async runDemoImport() {
        const fileInput = document.getElementById('demoFile');
        const file = fileInput.files[0];
        const scenario = document.getElementById('testScenario').value;

        if (!file) {
            this.showDemoResult(`
            <div class="alert alert-warning">
                <i class="fas fa-exclamation-triangle"></i> Please select a CSV file
            </div>
        `);
            return;
        }

        this.showDemoResult(`
        <div class="alert alert-info">
            <i class="fas fa-spinner fa-spin"></i> Running import with scenario: <strong>${scenario}</strong>...
        </div>
    `);

        const formData = new FormData();
        formData.append('file', file);

        try {
            const url = `/api/import/transactional?testMode=true&testScenario=${scenario}`;
            const response = await fetch(url, {
                method: 'POST',
                body: formData
            });

            const result = await response.json();

            // Логика обработки результатов тестовых сценариев
            if (scenario === 'normal') {
                // Для нормального сценария ожидаем успех
                if (result.success && result.status === 'COMPLETED') {
                    this.showDemoResult(`
                        <div class="alert alert-success">
                            <h5><i class="fas fa-check-circle"></i> Success: Normal Operation</h5>
                            <p>The distributed transaction completed successfully as expected.</p>
                            <hr>
                            <div class="row">
                                <div class="col-md-6">
                                    <strong>MinIO:</strong> ${result.minioFile ? 'File saved' : 'No file'}<br>
                                    <strong>Database:</strong> ${result.imported || 0} cities imported<br>
                                    <strong>Import ID:</strong> ${result.importId || 'N/A'}
                                </div>
                                <div class="col-md-6">
                                    <strong>Transaction:</strong> Committed<br>
                                    <strong>Status:</strong> ${result.status || 'COMPLETED'}<br>
                                    <strong>Success:</strong> ${result.success ? 'Yes' : 'No'}
                                </div>
                            </div>
                        </div>
                    `);
                } else {
                    // Если нормальный сценарий провалился
                    this.showDemoResult(`
                        <div class="alert alert-danger">
                            <h5><i class="fas fa-times-circle"></i> Unexpected Failure in Normal Scenario</h5>
                            <p>The import failed when it should have succeeded for scenario: ${scenario}</p>
                            <p><strong>Error:</strong> ${result.message || 'Unknown error'}</p>
                            <p><strong>Status:</strong> ${result.status || 'FAILED'}</p>
                        </div>
                    `);
                }
            } else {
                // Для сценариев с ошибками ожидаем провал
                if (!result.success || result.status === 'FAILED') {
                    this.showDemoResult(`
                        <div class="alert alert-success">
                            <h5><i class="fas fa-check-circle"></i> Success: Rollback Verified</h5>
                            <p>The transaction failed as expected for scenario: <strong>${scenario}</strong></p>
                            <p>Transaction was properly rolled back maintaining data consistency.</p>
                            <hr>
                            <div class="row">
                                <div class="col-md-6">
                                    <strong>Scenario:</strong> ${scenario}<br>
                                    <strong>Expected:</strong> Failure with rollback<br>
                                    <strong>Actual:</strong> ✓ Rollback executed
                                </div>
                                <div class="col-md-6">
                                    <strong>Consistency:</strong> ✓ Maintained<br>
                                    <strong>Atomicity:</strong> ✓ All-or-nothing<br>
                                    <strong>State:</strong> ✓ Clean
                                </div>
                            </div>
                            <hr>
                            <p class="mb-0">
                                <strong>Error (simulated):</strong> ${result.message || 'Simulated error'}<br>
                                <strong>Import ID:</strong> ${result.importId || 'N/A'}
                            </p>
                        </div>
                    `);
                } else {
                    // Если сценарий с ошибкой завершился успешно - это проблема
                    this.showDemoResult(`
                        <div class="alert alert-warning">
                            <h5><i class="fas fa-exclamation-triangle"></i> Warning: Unexpected Success</h5>
                            <p>The import succeeded when it should have failed for scenario: ${scenario}</p>
                            <p>This might indicate that the simulation flag was not set correctly.</p>
                            <hr>
                            <div class="row">
                                <div class="col-md-6">
                                    <strong>Scenario:</strong> ${scenario}<br>
                                    <strong>Expected:</strong> Failure<br>
                                    <strong>Actual:</strong> Success
                                </div>
                                <div class="col-md-6">
                                    <strong>Status:</strong> ${result.status || 'COMPLETED'}<br>
                                    <strong>Success:</strong> ${result.success ? 'Yes' : 'No'}
                                </div>
                            </div>
                        </div>
                    `);
                }
            }

        } catch (error) {
            this.showDemoResult(`
                <div class="alert alert-danger">
                    <h5><i class="fas fa-times-circle"></i> Network Error</h5>
                    <p><strong>Error:</strong> ${error.message}</p>
                </div>
            `);
        }

        // Обновляем статус симуляции
        this.updateSimulationStatus();
    }

    showDemoResult(message) {
        const resultDiv = document.getElementById('demoResult');
        if (resultDiv) {
            resultDiv.innerHTML = message;
            resultDiv.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }
}