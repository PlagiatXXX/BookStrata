import { SEOHead } from "@/components/SEO/SEOHead";
import { Breadcrumbs } from "@/components/SEO/Breadcrumbs";

export default function PrivacyPage() {
  const operatorEmail =
    import.meta.env.VITE_OPERATOR_EMAIL || "bookstrata@mail.ru";

  return (
    <div className="min-h-screen bg-zinc-50 py-16 px-4">
      <SEOHead
        title="Политика конфиденциальности BookStrata — защита данных"
        description="Политика конфиденциальности BookStrata. Какие данные мы собираем, как храним и защищаем, ваши права по 152-ФЗ при использовании сервиса тир лист книг."
        url="/privacy"
        breadcrumbs={[
          { name: "Главная", url: "/" },
          { name: "Политика конфиденциальности", url: "/privacy" },
        ]}
      />
      <div className="max-w-3xl mx-auto">
        <Breadcrumbs
          items={[{ label: "Политика конфиденциальности" }]}
          theme="light"
        />

        <h1 className="text-2xl font-bold text-slate-900 mb-6">
          Политика конфиденциальности
        </h1>
        <p className="text-sm text-slate-500 mb-8">
          Последнее обновление: {new Date().toLocaleDateString("ru-RU")}
        </p>

        <div className="space-y-6 text-sm text-slate-700 leading-relaxed">
          <section>
            <h2 className="text-lg font-semibold text-slate-800 mb-2">
              Сведения об операторе
            </h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                Оператор персональных данных:{" "}
                {import.meta.env.VITE_OPERATOR_NAME}
              </li>
              <li>
                Контактный email:{" "}
                <a
                  href={`mailto:${operatorEmail}`}
                  className="text-orange-500 hover:underline"
                >
                  {operatorEmail}
                </a>
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-800 mb-2">
              1. Какие данные мы собираем
            </h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                Имя пользователя (логин) и адрес электронной почты — для
                создания и идентификации аккаунта
              </li>
              <li>
                Пароль — в зашифрованном виде (bcrypt), мы не храним пароли в
                открытом виде
              </li>
              <li>
                Аватар и изображения — которые вы загружаете или генерируете
                через сервис
              </li>
              <li>
                Данные OAuth-аккаунтов (VK, Google) — ID, имя и email при входе
                через соцсети
              </li>
              <li>
                Контент тир-листов — списки книг, оценки, расположение по
                категориям
              </li>
              <li>Сообщения в обсуждениях и чате</li>
              <li>Голосования в битвах и оценки книг</li>
              <li>Информация о донатах</li>
              <li>Опыт (xp) и звания</li>
              <li>Информация о блокировках и предупреждениях (модерация)</li>
              <li>Дата и время регистрации, последнего входа</li>
              <li>
                IP-адрес и данные User-Agent — для защиты от злоупотреблений и
                аналитики
              </li>
              <li>
                События посещений и целей из необязательного опроса на страницах
                книг; ответы не включают поисковые фразы или свободный текст
              </li>
              <li>
                Устойчивый анонимный идентификатор браузера{" "}
                <code>anonymousId</code>, хранящийся в localStorage для
                аналитики сессий и отчётов
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-800 mb-2">
              2. Как мы используем данные
            </h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                Для предоставления доступа к сервису (авторизация, сохранение
                контента)
              </li>
              <li>
                Для коммуникации: уведомления о подтверждении email, сбросе
                пароля
              </li>
              <li>
                Для модерации: проверка NSFW-контента, обработка жалоб,
                блокировки нарушителей
              </li>
              <li>Для улучшения сервиса: анонимная статистика использования</li>
              <li>Мы НЕ продаём ваши данные третьим лицам</li>
              <li>
                Мы НЕ используем данные для рекламных рассылок без вашего
                согласия
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-800 mb-2">
              3. Хранение и защита данных
            </h2>
            <p>
              Данные хранятся на серверах в Российской Федерации. Мы используем
              отраслевые стандарты безопасности: шифрование паролей (bcrypt),
              JWT-токены с ограниченным сроком действия, HTTPS-соединение,
              защиту от SQL-инъекций через Prisma ORM.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-800 mb-2">
              4. Передача данных третьим лицам
            </h2>
            <p>Мы можем передавать данные только в следующих случаях:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                По требованию уполномоченных органов РФ (в соответствии с
                152-ФЗ)
              </li>
              <li>
                Для обработки изображений: собственное S3-хранилище и CDN
                (Timeweb Cloud, Российская Федерация), TensorFlow.js
                (NSFW-проверка на стороне клиента)
              </li>
              <li>Для отправки email: Яндекс.Почта (Российская Федерация)</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-800 mb-2">
              5. Cookie и localStorage
            </h2>
            <p>
              Мы используем HTTP-only cookie для refresh-токена (недоступен из
              JavaScript). В localStorage хранятся устойчивый идентификатор
              браузера для аналитики, а также отметка о прошлом показе
              необязательного опроса. Эти значения помогают считать сессии и
              повторные показы; они не означают полную анонимность посетителя.
              Вы можете очистить localStorage в настройках браузера. Cookie и
              localStorage опроса не используются для рекламы.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-800 mb-2">
              6. Срок хранения данных
            </h2>
            <p>
              Ваши персональные данные хранятся до момента удаления учётной
              записи. Неподтверждённые аккаунты (без верификации email)
              автоматически удаляются через 24 часа после регистрации. После
              удаления аккаунта все связанные с ним данные безвозвратно
              уничтожаются.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-800 mb-2">
              7. Ваши права (152-ФЗ)
            </h2>
            <p>
              В соответствии с Федеральным законом «О персональных данных» №
              152-ФЗ вы имеете право:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                Получить информацию об обработке ваших персональных данных
              </li>
              <li>
                Требовать уточнения, блокирования или уничтожения ваших данных
              </li>
              <li>Отозвать согласие на обработку персональных данных</li>
              <li>Обжаловать действия оператора в уполномоченном органе</li>
            </ul>
            <p className="mt-2">
              Для запроса на удаление аккаунта или по иным вопросам, связанным с
              персональными данными, напишите на email:
              <a
                href={`mailto:${operatorEmail}`}
                className="text-orange-500 hover:underline ml-1"
              >
                {operatorEmail}
              </a>
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-slate-800 mb-2">
              8. Контактная информация
            </h2>
            <p>
              По всем вопросам, связанным с обработкой персональных данных,
              обращайтесь:
            </p>
            <ul className="list-disc pl-5 space-y-1 mt-1">
              <li>
                Email:{" "}
                <a
                  href={`mailto:${operatorEmail}`}
                  className="text-orange-500 hover:underline"
                >
                  {operatorEmail}
                </a>
              </li>
              <li>Оператор: {import.meta.env.VITE_OPERATOR_NAME}</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
