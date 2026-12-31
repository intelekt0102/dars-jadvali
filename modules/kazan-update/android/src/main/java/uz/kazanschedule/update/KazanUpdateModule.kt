package uz.kazanschedule.update

import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class KazanUpdateModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("KazanUpdate")

    AsyncFunction("check") { offer: Boolean, promise: Promise ->
      val activity = appContext.currentActivity

      if (activity == null) {
        promise.resolve("none")
      } else {
        try {
          KazanUpdate.check(AppUpdateManagerFactory.create(activity.applicationContext), activity, offer) { promise.resolve(it) }
        } catch (_: Exception) {
          promise.resolve("error")
        }
      }
    }
  }
}
