package uz.kazanschedule.widget

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject

/**
 * Bugungi darslar vidjeti. Nima ko'rinishini dastur oldindan «kadrlar» qilib beradi (src/widgetData.ts), bu yerda
 * vaqtiga mos kadr chiziladi va keyingisiga budilnik qo'yiladi. Budilnik telefonni uyg'otmaydi: ekran o'chiq bo'lsa kutadi.
 */
class KazanWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = refresh(context)

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) = refresh(context)

  override fun onDisabled(context: Context) {
    context.getSystemService(AlarmManager::class.java)?.cancel(tick(context))
  }

  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)

    when (intent.action) {
      TICK, Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED, Intent.ACTION_MY_PACKAGE_REPLACED -> refresh(context)
    }
  }

  companion object {
    private const val TICK = "uz.kazanschedule.widget.TICK"
    private const val FILE = "kazan-widget"
    private const val FRAMES = "frames"
    private const val MAX_ROWS = 10

    fun save(context: Context, json: String) {
      context.getSharedPreferences(FILE, Context.MODE_PRIVATE).edit().putString(FRAMES, json).apply()
    }

    fun refresh(context: Context, now: Long = System.currentTimeMillis()) {
      val manager = AppWidgetManager.getInstance(context) ?: return
      val ids = manager.getAppWidgetIds(ComponentName(context, KazanWidget::class.java))
      if (ids.isEmpty()) return

      val frames = load(context)
      val current = frames.lastOrNull { it.getLong("at") <= now }

      for (id in ids) {
        try {
          manager.updateAppWidget(id, draw(context, current, manager.getAppWidgetOptions(id)))
        } catch (error: Exception) {
          Log.w("KazanWidget", "Vidjet chizilmadi", error)
        }
      }

      schedule(context, frames.firstOrNull { it.getLong("at") > now }?.getLong("at"))
    }

    private fun load(context: Context): List<JSONObject> = try {
      val frames = JSONArray(context.getSharedPreferences(FILE, Context.MODE_PRIVATE).getString(FRAMES, "[]"))
      List(frames.length()) { frames.getJSONObject(it) }.onEach { it.getLong("at") }
    } catch (error: Exception) {
      emptyList()
    }

    fun draw(context: Context, frame: JSONObject?, options: Bundle?): RemoteViews {
      val views = RemoteViews(context.packageName, R.layout.kazan_widget)
      context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
        views.setOnClickPendingIntent(android.R.id.background, PendingIntent.getActivity(context, 0, it, FLAGS))
      }
      views.removeAllViews(R.id.kazan_rows)
      if (frame == null) return views // hali ma'lumot yo'q: «Jadvalni ko'rish uchun bosing»

      val note = frame.optString("note")
      views.setTextViewText(R.id.kazan_title, frame.optString("title"))
      views.setTextViewText(R.id.kazan_side, frame.optString("side"))
      views.setViewVisibility(R.id.kazan_side, if (wide(options)) View.VISIBLE else View.GONE)
      views.setTextViewText(R.id.kazan_note, note)
      views.setViewVisibility(R.id.kazan_note, if (note.isEmpty()) View.GONE else View.VISIBLE)

      for (row in fit(frame.optJSONArray("rows"), capacity(context, options))) {
        val layout = when (row.optString("kind")) {
          "now" -> R.layout.kazan_widget_now
          "past" -> R.layout.kazan_widget_past
          else -> R.layout.kazan_widget_next
        }
        views.addView(R.id.kazan_rows, RemoteViews(context.packageName, layout).apply {
          setTextViewText(R.id.kazan_time, row.optString("time"))
          setTextViewText(R.id.kazan_text, row.optString("text"))
        })
      }

      return views
    }

    /** Joy yetmasa, avval o'tgan darslar tushib qoladi, keyin eng kechkilari (o'rniga «+2»). */
    fun fit(rows: JSONArray?, capacity: Int): List<JSONObject> {
      val all = List(rows?.length() ?: 0) { rows!!.getJSONObject(it) }.toMutableList()
      while (all.size > capacity && all.first().optString("kind") == "past") all.removeAt(0)
      if (all.size <= capacity) return all
      if (capacity == 1) return all.take(1)

      val shown = all.take(capacity - 1)
      return shown + JSONObject().put("time", "+${all.size - shown.size}").put("text", all[shown.size].optString("time") + " …").put("kind", "past")
    }

    private fun wide(options: Bundle?): Boolean {
      val width = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH) ?: 0
      return width == 0 || width >= 200
    }

    fun capacity(context: Context, options: Bundle?): Int {
      // Tik holatdagi balandlik; launcher bermasa — odatiy 2 qator katak
      val height = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT)?.takeIf { it > 0 } ?: 110
      val scale = context.resources.configuration.fontScale.coerceAtLeast(1f)
      return ((height - 18 - 19 * scale) / (4 + 20 * scale)).toInt().coerceIn(1, MAX_ROWS)
    }

    private fun schedule(context: Context, at: Long?) {
      val alarms = context.getSystemService(AlarmManager::class.java) ?: return
      if (at == null) return alarms.cancel(tick(context))

      try {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms()) alarms.setExact(AlarmManager.RTC, at + 500, tick(context))
        else alarms.set(AlarmManager.RTC, at + 500, tick(context))
      } catch (error: SecurityException) {
        alarms.set(AlarmManager.RTC, at + 500, tick(context))
      }
    }

    private const val FLAGS = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

    private fun tick(context: Context): PendingIntent =
      PendingIntent.getBroadcast(context, 0, Intent(context, KazanWidget::class.java).setAction(TICK), FLAGS)
  }
}
