$('body').on('click','.checkbox-company',function(){
  if($('.js-tabs-node--switch[data-target="#tabs-person"]').hasClass('co-tabs-node--active')){
    $('.js-tabs-node--switch[data-target="#tabs-organization"]').trigger('click');
  }else{
    $('.js-tabs-node--switch[data-target="#tabs-person"]').trigger('click');
  }
});
$('body').on('click','.fake-submit',function(){
  $('#create_order').trigger('click');
});
$('#client_phone').val('+7')
  $('.co-input:has(.co-input-description)').each(function(){
    $(this).find('input').attr('placeholder',$(this).find('.co-input-description').text());
  });
  $('.co-payment_method-description:has(img), .co-delivery_method-description:has(img)').each(function(){
    $(this).prev().css('--icon','url('+$(this).find('img').attr('src')+')');
  });
  $('.co-delivery_method-title').each(function(){
    $(this).html($(this).html().replace(/\((.*?)\)/g,'<span class="time">$1</span>'));
  });
  $('.show-order').click(function(){
    event.preventDefault();
    $(this).toggleClass('is-active').next().slideToggle();
  });

$(document).on('selected:insales:payment', function(){
  setTimeout(function(){
    $('.order-total').text($('#total_price').text());
  },100);
});
EventBus.subscribe('update_items:insales:cart', function(data) {    
    let productsOldTotal = 0;

data.order_lines.forEach(function(item){

  let oldPrice = item.product.old_price
    ? Number(item.product.old_price)
    : Number(item.product.price);

  productsOldTotal += oldPrice * item.quantity;

});

if(productsOldTotal > data.total_price){
  $('.order-discount')
    .text(Shop.money.format(productsOldTotal - data.total_price))
    .parent()
    .addClass('is-active');
}

$('.order-price')
  .text(Shop.money.format(data.total_price));

$('.order-price')
  .text(Shop.money.format(productsOldTotal));

$('.credit span')
  .html(Shop.money.format(data.total_price/3).replace('₸','').trim())
  .parent()
  .addClass('is-active');
  });

$('.credit').on('click',function(){
  event.preventDefault();
  $(this).find('.credit-modal-1').addClass('is-active');
});

$(document).on('mouseup', function(e){
    const $modal = $('.credit-modal-1.is-active');
    if (!$modal.length) return;
    if (
      !$modal.is(e.target) &&
      $modal.has(e.target).length === 0 &&
      !$(e.target).closest('.credit .link').length
    ) {
    $modal.removeClass('is-active');
  }
});

/** 
 * Guru Helper: +7 в телефоне, но фокус на ФИО
 */
document.addEventListener('click', function(event) {
  // Проверяем нажатие на кнопку вызова формы
  if (event.target.closest('[data-quick-checkout]')) {
    
    // Ждем отрисовки окна (300мс для надежности)
    setTimeout(function() {
      const modal = document.querySelector('#insales-quick-checkout-dialog');
      if (!modal) return;

      const inputs = modal.querySelectorAll('.m-input-field, input[type="text"], input[type="tel"]');
      
      if (inputs.length >= 2) {
        const nameInput = inputs[0];  // Поле ФИО
        const phoneInput = inputs[1]; // Поле Телефона

        // 1. Заполняем телефон, если он пуст
        if (!phoneInput.value || phoneInput.value === '') {
          phoneInput.value = '+7';
        }

        // 2. Убираем +7 из поля ФИО (на случай ошибок автозаполнения)
        if (nameInput.value === '+7') {
          nameInput.value = '';
        }

        // 3. ПЕРЕНОСИМ КУРСОР В ПОЛЕ ФИО
        nameInput.focus();
        
        // Дополнительный фикс для Chrome (ставим курсор в конец текста, если он там есть)
        const val = nameInput.value;
        nameInput.value = '';
        nameInput.value = val;
      }
    }, 300);
  }
});

document.addEventListener('click', function(event) {
  if (event.target.closest('[data-quick-checkout]')) {
    setTimeout(function() {
      const modal = document.querySelector('#insales-quick-checkout-dialog');
      if (!modal) return;
      const inputs = modal.querySelectorAll('.m-input-field, input[type="text"], input[type="tel"]');
      if (inputs.length >= 2) {
        if (!inputs[1].value) inputs[1].value = '+7';
        inputs[0].focus();
      }
    }, 400);
  }
});
/** 
 * Guru Helper: +7, фокус и анимация кнопки
 */
document.addEventListener('click', function(event) {
  const target = event.target;
  
  // При клике на "Купить в один клик" на сайте
  if (target.closest('[data-quick-checkout]')) {
    setTimeout(function() {
      const modal = document.querySelector('#insales-quick-checkout-dialog');
      if (!modal) return;
      
      const inputs = modal.querySelectorAll('.m-input-field, input[type="text"], input[type="tel"]');
      if (inputs.length >= 2) {
        if (!inputs[1].value) inputs[1].value = '+7';
        inputs[0].focus();
      }
    }, 400);
  }
  
  // При клике на "ОФОРМИТЬ ЗАКАЗ" в самой модалке
  if (target.classList.contains('m-modal-button')) {
    const originalText = target.innerText;
    target.innerText = 'Отправка...';
    target.classList.add('is-loading');
    
    // Если по какой-то причине форма не отправилась, возвращаем текст через 5 сек
    setTimeout(() => {
        if (target.innerText === 'Отправка...') {
            target.innerText = originalText;
            target.classList.remove('is-loading');
        }
    }, 5000);
  }
});





