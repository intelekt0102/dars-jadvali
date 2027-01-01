package uz.kazanschedule.update

import android.app.Activity
import com.google.android.play.core.appupdate.AppUpdateManager
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.UpdateAvailability

/**
 * Google Play'ning «Update available» oynasi. Matni, tugmalari va tili — Google'niki.
 * Ilova Play Market'dan o'rnatilmagan bo'lsa (APK fayl), Play javob bermaydi va hech narsa ko'rinmaydi.
 */
object KazanUpdate {
  /**
   * offer = false: faqat boshlanib, yarmida qolgan yangilanish davom ettiriladi.
   * done: "shown" — oyna ochildi, "none" — yangilanish yo'q yoki hozir taklif qilinmaydi, "error" — Play javob bermadi.
   */
  fun check(manager: AppUpdateManager, activity: Activity, offer: Boolean, done: (String) -> Unit) {
    manager.appUpdateInfo
      .addOnFailureListener { done("error") }
      .addOnSuccessListener { info ->
        val started = info.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS
        val found = info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE &&
          info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)

        if (activity.isFinishing || activity.isDestroyed || !(started || (offer && found))) {
          done("none")
        } else {
          try {
            manager.startUpdateFlow(info, activity, AppUpdateOptions.newBuilder(AppUpdateType.IMMEDIATE).build())
            done("shown")
          } catch (_: Exception) {
            done("error")
          }
        }
      }
  }
}
