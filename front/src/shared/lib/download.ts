/* Скачать файл по адресу, не уходя со страницы: сервер отдаёт его вложением
   (выгрузки в Excel — лист, история карточки, изменения по турниру). Ссылкой, а
   не `fetch`: скачивание ведёт сам браузер. `download` стоит намеренно — без
   него отказ сервера увёл бы человека со страницы на текст ошибки. */

export function downloadFile(href: string) {
  const a = document.createElement('a');
  a.href = href;
  a.download = '';
  document.body.appendChild(a);
  a.click();
  a.remove();
}
