// Track B owns this page.
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { card } from '../components/recipe/ui'

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={`${card} space-y-2`}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}

export default function Privacy() {
  return (
    <div className="space-y-4 leading-relaxed text-stone-800">
      <h1 className="text-2xl font-bold">פרטיות ותנאי שימוש</h1>

      <Block title="מה נשמר">
        <ul className="list-disc space-y-1 ps-5">
          <li>מזהה חשבון אנונימי שנוצר אוטומטית בפתיחה הראשונה. אין שם משתמש ואין סיסמה.</li>
          <li>המתכונים, רשימת הקניות וקישורי השיתוף שיצרת.</li>
          <li>תמונות שהעלית. לפני ההעלאה התמונה מוקטנת ונשמרת מחדש, כך שמידע מוסתר בקובץ (כמו מיקום GPS) לא נשלח.</li>
          <li>כתובת מייל, רק אם בחרת לגבות את החשבון. היא משמשת רק לשליחת קוד כניסה.</li>
        </ul>
      </Block>

      <Block title="איפה">
        <p>
          הנתונים נשמרים אצל Supabase, בשרתים באיחוד האירופי (פרנקפורט, גרמניה). כל מתכון ותמונה נגישים רק לחשבון שלך. מתכון ששיתפת
          בקישור נגיש למי שקיבל את הקישור, עד שתבטל את השיתוף.
        </p>
      </Block>

      <Block title="בלי פרסומות ובלי מעקב">
        <p>אין באפליקציה פרסומות, אין כלי מעקב או אנליטיקס, והנתונים שלך לא נמכרים ולא מועברים לאף אחד.</p>
      </Block>

      <Block title="איך מוחקים הכל">
        <p>
          ב<Link to="/settings" className="text-brand-700 underline">הגדרות</Link> לחץ על "מחק את כל הנתונים". כל המתכונים, התמונות
          ורשימת הקניות יימחקו מהשרת. חשבון בלי גיבוי שאבד (למשל אחרי מחיקת האפליקציה) לא ניתן לשחזור.
        </p>
      </Block>

      <Block title="תנאי שימוש">
        <ul className="list-disc space-y-1 ps-5">
          <li>אתה אחראי לתוכן שאתה שומר ומשתף, ולוודא שמותר לך לשתף אותו.</li>
          <li>מתכון שיובא מאתר, מטיקטוק או מאינסטגרם נשמר עם קישור וקרדיט למקור. הזכויות במקור שייכות ליוצרים.</li>
          <li>האפליקציה לא מעתיקה ולא שומרת סרטונים. היא שומרת רק את פרטי המתכון וקישור לסרטון המקורי.</li>
          <li>השירות ניתן כמו שהוא, בלי התחייבות לזמינות. מומלץ לגבות את החשבון ולייצא את המתכונים מדי פעם.</li>
        </ul>
      </Block>
    </div>
  )
}
