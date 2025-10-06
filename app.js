// Глобальные переменные

let currentUser = null;

let receipts = [];

let qrScanner = null;

let currentScannedUrl = null;

let photoStream = null;

let currentCameraIndex = 0;

let availableCameras = [];

let capturedPhotoData = null;

let detectedQRFromPhoto = null;

// Инициализация приложения

document.addEventListener('DOMContentLoaded', function() {

    loadUserData();

    

    // Проверяем поддержку камеры

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {

        showNotification('Ваш браузер не поддерживает доступ к камере', 'error');

    } else {

        // Получаем список доступных камер

        getCameraList();

    }

});

// Управление экранами

function showScreen(screenId) {

    document.querySelectorAll('.screen').forEach(screen => {

        screen.classList.remove('active');

    });

    document.getElementById(screenId).classList.add('active');

}

// Уведомления

function showNotification(message, type = 'success') {

    const notification = document.createElement('div');

    notification.className = `notification ${type}`;

    notification.innerHTML = `

        <div style="display: flex; align-items: center; gap: 10px;">

            <i class="fas ${type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-exclamation-circle' : 'fa-info-circle'}"></i>

            <span>${message}</span>

        </div>

    `;

    

    document.getElementById('notifications').appendChild(notification);

    

    setTimeout(() => {

        notification.remove();

    }, 5000);

}

// Локальное хранилище

function saveToStorage(key, data) {

    localStorage.setItem(key, JSON.stringify(data));

}

function loadFromStorage(key) {

    const data = localStorage.getItem(key);

    return data ? JSON.parse(data) : null;

}

// Работа с пользователями

function login() {

    const username = document.getElementById('username').value.trim();

    if (!username) {

        showNotification('Введите имя пользователя', 'error');

        return;

    }

    

    currentUser = username;

    document.getElementById('currentUser').textContent = username;

    

    loadUserReceipts();

    showScreen('mainScreen');

    showNotification(`Добро пожаловать, ${username}!`);

}

function logout() {

    currentUser = null;

    receipts = [];

    document.getElementById('username').value = '';

    showScreen('loginScreen');

    showNotification('Вы вышли из системы');

}

function loadUserData() {

    const savedUser = loadFromStorage('currentUser');

    if (savedUser) {

        currentUser = savedUser;

        document.getElementById('currentUser').textContent = savedUser;

        loadUserReceipts();

        showScreen('mainScreen');

    }

}

// Работа с чеками

function loadUserReceipts() {

    if (!currentUser) return;

    

    const userReceipts = loadFromStorage(`receipts_${currentUser}`) || [];

    receipts = userReceipts;

    

    saveToStorage('currentUser', currentUser);

    updateReceiptsList();

    updateStats();

}

function saveUserReceipts() {

    if (!currentUser) return;

    saveToStorage(`receipts_${currentUser}`, receipts);

    updateReceiptsList();

    updateStats();

}

function updateStats() {

    const totalReceipts = receipts.length;

    const totalAmount = receipts.reduce((sum, receipt) => sum + (receipt.totalAmount || 0), 0);

    const totalVat = receipts.reduce((sum, receipt) => sum + (receipt.vatAmount || 0), 0);

    

    document.getElementById('totalReceipts').textContent = totalReceipts;

    document.getElementById('totalAmount').textContent = totalAmount.toFixed(2) + ' сум';

    document.getElementById('totalVat').textContent = totalVat.toFixed(2) + ' сум';

}

function updateReceiptsList() {

    const container = document.getElementById('receiptsList');

    

    if (receipts.length === 0) {

        container.innerHTML = `

            <div class="empty-state">

                <i class="fas fa-receipt"></i>

                <h3>Нет сохраненных чеков</h3>

                <p>Отсканируйте QR-код или сфотографируйте чек</p>

            </div>

        `;

        return;

    }

    

    container.innerHTML = receipts.map((receipt, index) => `

        <div class="receipt-item" onclick="showReceiptDetails(${index})">

            ${receipt.photo ? `<img src="${receipt.photo}" alt="Фото чека" class="receipt-thumbnail">` : ''}

            <div class="receipt-content">

                <div class="receipt-type-badge ${receipt.type === 'photo' ? 'receipt-type-photo' : 'receipt-type-qr'}">

                    <i class="fas ${receipt.type === 'photo' ? 'fa-camera' : 'fa-qrcode'}"></i>

                    ${receipt.type === 'photo' ? 'Фото' : 'QR-скан'}

                </div>

                <div class="receipt-header">

                    <div class="receipt-date">

                        <i class="fas fa-calendar"></i>

                        ${receipt.dateTime || 'Неизвестная дата'}

                    </div>

                    <div class="receipt-amount">

                        ${(receipt.totalAmount || 0).toFixed(2)} сум

                    </div>

                </div>

                <div class="receipt-seller">

                    <i class="fas fa-building"></i>

                    ${receipt.sellerName || 'Неизвестная организация'}

                </div>

                <div class="receipt-details">

                    <div class="receipt-detail">

                        <span>НДС:</span>

                        <span>${(receipt.vatAmount || 0).toFixed(2)} сум</span>

                    </div>

                    <div class="receipt-detail">

                        <span>Скриншот:</span>

                        <span>${receipt.screenshot ? 'Да' : 'Нет'}</span>

                    </div>

                </div>

            </div>

        </div>

    `).join('');

}

// ==================== НОВЫЕ ФУНКЦИИ ДЛЯ ФОТОГРАФИРОВАНИЯ ====================

// Получение списка камер

async function getCameraList() {

    try {

        const devices = await navigator.mediaDevices.enumerateDevices();

        availableCameras = devices.filter(device => device.kind === 'videoinput');

        console.log('Доступные камеры:', availableCameras.length);

    } catch (error) {

        console.error('Ошибка получения списка камер:', error);

    }

}

// Показать экран фотографирования

function showPhotoCapture() {

    showScreen('photoCaptureScreen');

    startPhotoCapture();

}

// Запуск фотографирования

async function startPhotoCapture() {

    try {

        // Останавливаем предыдущий поток если есть

        if (photoStream) {

            photoStream.getTracks().forEach(track => track.stop());

        }

        // Настройки для камеры

        const constraints = {

            video: {

                facingMode: currentCameraIndex === 0 ? 'environment' : 'user', // Задняя/передняя камера

                width: { ideal: 1920 },

                height: { ideal: 1080 }

            }

        };

        photoStream = await navigator.mediaDevices.getUserMedia(constraints);

        const video = document.getElementById('photoVideo');

        video.srcObject = photoStream;

        

        showNotification('Камера готова к съемке!');

        

    } catch (error) {

        console.error('Ошибка доступа к камере:', error);

        showNotification('Не удалось получить доступ к камере', 'error');

    }

}

// Переключение камеры

function switchCamera() {

    currentCameraIndex = currentCameraIndex === 0 ? 1 : 0;

    startPhotoCapture();

}

// Сделать фото

function takePhoto() {

    const video = document.getElementById('photoVideo');

    const canvas = document.getElementById('photoCanvas');

    const ctx = canvas.getContext('2d');

    

    // Устанавливаем размер canvas

    canvas.width = video.videoWidth;

    canvas.height = video.videoHeight;

    

    // Рисуем кадр из видео на canvas

    ctx.drawImage(video, 0, 0);

    

    // Получаем данные изображения

    capturedPhotoData = canvas.toDataURL('image/jpeg', 0.8);

    

    // Показываем предпросмотр

    showPhotoPreview();

    

    // Ищем QR-код на фото

    detectQRFromPhoto();

}

// Показать предпросмотр фото

function showPhotoPreview() {

    document.getElementById('photoCaptureContainer').style.display = 'none';

    document.getElementById('photoPreview').style.display = 'block';

    

    const img = document.getElementById('capturedPhoto');

    img.src = capturedPhotoData;

    

    showNotification('Фото сделано! Ищем QR-код...', 'success');

}

// Переснять фото

function retakePhoto() {

    document.getElementById('photoCaptureContainer').style.display = 'block';

    document.getElementById('photoPreview').style.display = 'none';

    capturedPhotoData = null;

    detectedQRFromPhoto = null;

}

// Поиск QR-кода на фото

async function detectQRFromPhoto() {

    const resultDiv = document.getElementById('qrDetectionResult');

    resultDiv.innerHTML = `

        <h4><i class="fas fa-search qr-scanning"></i> Поиск QR-кода...</h4>

        <div class="loader" style="margin: 10px auto;"></div>

    `;

    

    try {

        // Создаем изображение для обработки

        const img = new Image();

        img.onload = async function() {

            try {

                // Используем QR Scanner для поиска кода на изображении

                const result = await QrScanner.scanImage(img, {

                    returnDetailedScanResult: true,

                    highlightScanRegion: false,

                });

                

                detectedQRFromPhoto = result.data;

                

                resultDiv.innerHTML = `

                    <h4 class="success"><i class="fas fa-check-circle"></i> QR-код найден!</h4>

                    <div class="qr-detected-url">${detectedQRFromPhoto}</div>

                    <div style="margin-top: 10px; color: #28a745;">

                        <i class="fas fa-info-circle"></i>

                        Готово к сохранению

                    </div>

                `;

                resultDiv.className = 'qr-detection-result success';

                

                showNotification('QR-код успешно найден на фото!', 'success');

                

            } catch (error) {

                console.error('QR не найден:', error);

                

                resultDiv.innerHTML = `

                    <h4 class="error"><i class="fas fa-exclamation-triangle"></i> QR-код не найден</h4>

                    <p>Возможные причины:</p>

                    <ul style="text-align: left; margin: 10px 0;">

                        <li>QR-код размыт или плохо освещен</li>

                        <li>QR-код частично скрыт</li>

                        <li>Изображение слишком маленькое</li>

                    </ul>

                    <p><strong>Вы можете сохранить чек только с фото</strong></p>

                `;

                resultDiv.className = 'qr-detection-result error';

                

                showNotification('QR-код не найден, но вы можете сохранить фото чека', 'warning');

            }

        };

        

        img.src = capturedPhotoData;

        

    } catch (error) {

        console.error('Ошибка обработки изображения:', error);

        resultDiv.innerHTML = `

            <h4 class="error"><i class="fas fa-exclamation-circle"></i> Ошибка обработки</h4>

            <p>Попробуйте переснять фото</p>

        `;

        resultDiv.className = 'qr-detection-result error';

    }

}

// Сохранить чек с фото

function savePhotoReceipt() {

    if (!capturedPhotoData) {

        showNotification('Нет фото для сохранения', 'error');

        return;

    }

    

    // Останавливаем камеру

    if (photoStream) {

        photoStream.getTracks().forEach(track => track.stop());

        photoStream = null;

    }

    

    // Если QR найден, обрабатываем как обычно

    if (detectedQRFromPhoto) {

        currentScannedUrl = detectedQRFromPhoto;

        showScreen('processingScreen');

        processPhotoReceiptWithQR();

    } else {

        // Если QR не найден, сохраняем только фото

        savePhotoOnlyReceipt();

    }

}

// Обработка фото чека с QR

async function processPhotoReceiptWithQR() {

    // Показываем фото в процессе обработки

    document.getElementById('photoPreviewInProcessing').style.display = 'block';

    document.getElementById('processingPhoto').src = capturedPhotoData;

    

    // Обновляем текст первого шага

    document.getElementById('step1Text').textContent = 'QR-код найден на фото!';

    

    setStepCompleted('step1');

    processReceiptStep2();

}

// Сохранение чека только с фото (без QR)

function savePhotoOnlyReceipt() {

    const newReceipt = {

        id: Date.now(),

        type: 'photo',

        dateTime: new Date().toLocaleString('ru-RU'),

        sellerName: 'Не определено (только фото)',

        totalAmount: 0,

        vatAmount: 0,

        photo: capturedPhotoData,

        screenshot: null,

        originalUrl: null,

        createdAt: new Date().toISOString(),

        note: 'Чек сохранен только с фотографией, QR-код не обнаружен'

    };

    

    receipts.unshift(newReceipt);

    saveUserReceipts();

    

    showNotification('Фото чека сохранено!', 'success');

    showScreen('mainScreen');

}

// Закрыть экран фотографирования

function closePhotoCaptureScreen() {

    // Останавливаем камеру

    if (photoStream) {

        photoStream.getTracks().forEach(track => track.stop());

        photoStream = null;

    }

    

    // Сбрасываем состояние

    document.getElementById('photoCaptureContainer').style.display = 'block';

    document.getElementById('photoPreview').style.display = 'none';

    capturedPhotoData = null;

    detectedQRFromPhoto = null;

    

    showScreen('mainScreen');

}

// ==================== ОБНОВЛЕННЫЕ СУЩЕСТВУЮЩИЕ ФУНКЦИИ ====================

// QR Сканирование (без изменений)

function showQRScanner() {

    showScreen('scannerScreen');

    initQRScanner();

}

function initQRScanner() {

    const qrReaderElement = document.getElementById('qr-reader');

    

    if (qrScanner) {

        qrScanner.destroy();

    }

    

    qrScanner = new QrScanner(

        document.createElement('video'),

        result => handleQRScanResult(result),

        {

            onDecodeError: error => {

                console.log('QR scan error:', error);

            },

            highlightScanRegion: true,

            highlightCodeOutline: true,

        }

    );

    

    qrReaderElement.innerHTML = '';

    qrReaderElement.appendChild(qrScanner.$video);

    

    qrScanner.start().catch(error => {

        console.error('Camera error:', error);

        showNotification('Не удалось получить доступ к камере. Проверьте разрешения.', 'error');

    });

}

function handleQRScanResult(result) {

    currentScannedUrl = result.data;

    

    if (qrScanner) {

        qrScanner.stop();

    }

    

    document.getElementById('scannedUrl').textContent = currentScannedUrl;

    document.getElementById('scanResult').style.display = 'block';

    

    showNotification('QR-код успешно отсканирован!');

}

function closeScannerScreen() {

    if (qrScanner) {

        qrScanner.stop();

        qrScanner.destroy();

        qrScanner = null;

    }

    

    showScreen('mainScreen');

}

// Обработка чека (обновленная)

function processScannedReceipt() {

    if (!currentScannedUrl) {

        showNotification('Нет данных для обработки', 'error');

        return;

    }

    

    showScreen('processingScreen');

    // Для QR сканирования сразу переходим к загрузке страницы

    processReceiptStep2();

}

async function processReceiptStep2() {

    setStepActive('step2');

    

    try {

        // Показываем предпросмотр страницы

        const iframe = document.getElementById('receiptFrame');

        iframe.src = currentScannedUrl;

        document.getElementById('receiptPreview').style.display = 'block';

        

        setTimeout(() => {

            setStepCompleted('step2');

            processReceiptStep3();

        }, 2000);

        

    } catch (error) {

        showNotification('Ошибка загрузки страницы чека', 'error');

        cancelProcessing();

    }

}

async function processReceiptStep3() {

    setStepActive('step3');

    

    try {

        const receiptData = await mockParseReceipt(currentScannedUrl);

        

        setTimeout(() => {

            setStepCompleted('step3');

            processReceiptStep4(receiptData);

        }, 1500);

        

    } catch (error) {

        showNotification('Ошибка извлечения данных', 'error');

        cancelProcessing();

    }

}

function processReceiptStep4(receiptData) {

    setStepActive('step4');

    

    try {

        const newReceipt = {

            id: Date.now(),

            type: capturedPhotoData ? 'photo' : 'qr',

            dateTime: receiptData.dateTime || new Date().toLocaleString('ru-RU'),

            sellerName: receiptData.sellerName || 'Неизвестная организация',

            totalAmount: receiptData.totalAmount || 0,

            vatAmount: receiptData.vatAmount || 0,

            photo: capturedPhotoData, // Сохраняем фото если есть

            screenshot: null,

            originalUrl: currentScannedUrl,

            createdAt: new Date().toISOString()

        };

        

        receipts.unshift(newReceipt);

        saveUserReceipts();

        

        setTimeout(() => {

            setStepCompleted('step4');

            showNotification('Чек успешно сохранен!');

            

            // Сбрасываем данные фото

            capturedPhotoData = null;

            detectedQRFromPhoto = null;

            

            setTimeout(() => {

                showScreen('mainScreen');

            }, 1000);

        }, 1000);

        

    } catch (error) {

        showNotification('Ошибка сохранения чека', 'error');

        cancelProcessing();

    }

}

// Вспомогательные функции для обработки

function setStepActive(stepId) {

    document.getElementById(stepId).classList.add('active');

}

function setStepCompleted(stepId) {

    const step = document.getElementById(stepId);

    step.classList.remove('active');

    step.classList.add('completed');

}

function cancelProcessing() {

    showScreen('mainScreen');

    resetProcessingSteps();

    

    // Сбрасываем данные фото

    capturedPhotoData = null;

    detectedQRFromPhoto = null;

}

function resetProcessingSteps() {

    ['step1', 'step2', 'step3', 'step4'].forEach(stepId => {

        const step = document.getElementById(stepId);

        step.classList.remove('active', 'completed');

    });

    

    // Скрываем превью

    document.getElementById('receiptPreview').style.display = 'none';

    document.getElementById('photoPreviewInProcessing').style.display = 'none';

}

// Имитация парсинга чека

async function mockParseReceipt(url) {

    return new Promise(resolve => {

        setTimeout(() => {

            resolve({

                dateTime: new Date().toLocaleString('ru-RU'),

                sellerName: 'ООО "Пример"',

                totalAmount: Math.random() * 100000,

                vatAmount: Math.random() * 10000

            });

        }, 1000);

    });

}

// Детали чека (ОБНОВЛЕННАЯ)

function showReceiptDetails(index) {

    const receipt = receipts[index];

    if (!receipt) return;

    

    const detailsHTML = `

        <div style="margin-bottom: 20px;">

            <h3 style="color: #667eea; margin-bottom: 15px;">

                <i class="fas fa-receipt"></i>

                Информация о чеке

            </h3>

            <div style="display: grid; gap: 10px;">

                <div><strong>Тип:</strong> 

                    <span class="receipt-type-badge ${receipt.type === 'photo' ? 'receipt-type-photo' : 'receipt-type-qr'}">

                        <i class="fas ${receipt.type === 'photo' ? 'fa-camera' : 'fa-qrcode'}"></i>

                        ${receipt.type === 'photo' ? 'Фото чека' : 'QR-скан'}

                    </span>

                </div>

                <div><strong>Дата и время:</strong> ${receipt.dateTime}</div>

                <div><strong>Организация:</strong> ${receipt.sellerName}</div>

                <div><strong>Общая сумма:</strong> ${receipt.totalAmount.toFixed(2)} сум</div>

                <div><strong>НДС (QQS):</strong> ${receipt.vatAmount.toFixed(2)} сум</div>

                ${receipt.originalUrl ? `<div><strong>Ссылка:</strong> <a href="${receipt.originalUrl}" target="_blank">${receipt.originalUrl}</a></div>` : ''}

                <div><strong>Дата добавления:</strong> ${new Date(receipt.createdAt).toLocaleString('ru-RU')}</div>

                ${receipt.note ? `<div><strong>Примечание:</strong> ${receipt.note}</div>` : ''}

            </div>

        </div>

    `;

    

    document.getElementById('receiptDetails').innerHTML = detailsHTML;

    

    // Показываем фото чека если есть

    const photoContainer = document.getElementById('receiptPhoto');

    if (receipt.photo) {

        photoContainer.innerHTML = `

            <h4><i class="fas fa-camera"></i> Фото чека:</h4>

            <img src="${receipt.photo}" alt="Фото чека" style="max-width: 100%; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">

            <div class="photo-info">

                <i class="fas fa-info-circle"></i>

                Сохранено: ${new Date(receipt.createdAt).toLocaleString('ru-RU')}

            </div>

        `;

    } else {

        photoContainer.innerHTML = '';

    }

    

    // Показываем скриншот если есть

    const screenshotContainer = document.getElementById('receiptScreenshot');

    if (receipt.screenshot) {

        screenshotContainer.innerHTML = `

            <h4 style="margin-top: 20px;">Скриншот страницы:</h4>

            <img src="${receipt.screenshot}" alt="Скриншот чека" style="max-width: 100%; border-radius: 8px;">

        `;

    } else if (receipt.type === 'qr') {

        screenshotContainer.innerHTML = `

            <p style="color: #666; font-style: italic; margin-top: 20px;">Скриншот страницы недоступен</p>

        `;

    } else {

        screenshotContainer.innerHTML = '';

    }

    

    document.getElementById('receiptModal').classList.add('active');

}

function closeReceiptModal() {

    document.getElementById('receiptModal').classList.remove('active');

}

// Экспорт в Excel (ОБНОВЛЕННЫЙ)

function exportToExcel() {

    if (receipts.length === 0) {

        showNotification('Нет данных для экспорта', 'warning');

        return;

    }

    

    try {

        const wb = XLSX.utils.book_new();

        

        // Подготавливаем данные

        const data = [

            [`Пользователь: ${currentUser}`],

            [], // Пустая строка

            ['№', 'Тип', 'Дата и время', 'Организация', 'Общая сумма', 'НДС (QQS)', 'Есть фото', 'Ссылка']

        ];

        

        receipts.forEach((receipt, index) => {

            data.push([

                index + 1,

                receipt.type === 'photo' ? 'Фото' : 'QR-скан',

                receipt.dateTime,

                receipt.sellerName,

                receipt.totalAmount.toFixed(2),

                receipt.vatAmount.toFixed(2),

                receipt.photo ? 'Да' : 'Нет',

                receipt.originalUrl || 'Нет'

            ]);

        });

        

        // Создаем лист

        const ws = XLSX.utils.aoa_to_sheet(data);

        

        // Устанавливаем ширину колонок

        const colWidths = [

            { wch: 5 },   // №

            { wch: 10 },  // Тип

            { wch: 20 },  // Дата

            { wch: 30 },  // Организация

            { wch: 15 },  // Сумма

            { wch: 15 },  // НДС

            { wch: 10 },  // Фото

            { wch: 50 }   // Ссылка

        ];

        ws['!cols'] = colWidths;

        

        // Добавляем лист в книгу

        XLSX.utils.book_append_sheet(wb, ws, 'Чеки');

        

        // Экспортируем файл

        const fileName = `Чеки_${currentUser}_${new Date().toISOString().split('T')[0]}.xlsx`;

        XLSX.writeFile(wb, fileName);

        

        showNotification(`Файл ${fileName} успешно экспортирован!`);

        

    } catch (error) {

        console.error('Export error:', error);

        showNotification('Ошибка экспорта в Excel', 'error');

    }

}

// Закрытие модального окна при клике вне его

window.onclick = function(event) {

    const modal = document.getElementById('receiptModal');

    if (event.target === modal) {

        closeReceiptModal();

    }

}

// Обработка ошибок

window.addEventListener('error', function(e) {

    console.error('Application error:', e.error);

    showNotification('Произошла ошибка в приложении', 'error');

});

// Обработка закрытия страницы (остановка камеры)

window.addEventListener('beforeunload', function() {

    if (photoStream) {

        photoStream.getTracks().forEach(track => track.stop());

    }

    if (qrScanner) {

        qrScanner.stop();

    }

});