package uz.kazanschedule.widget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.os.Build
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class KazanWidgetModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  private val manager: AppWidgetManager
    get() = AppWidgetManager.getInstance(context)

  private val provider: ComponentName
    get() = ComponentName(context, KazanWidget::class.java)

  override fun definition() = ModuleDefinition {
    Name("KazanWidget")

    Function("setFrames") { json: String ->
      KazanWidget.save(context, json)
      KazanWidget.refresh(context)
    }

    Function("count") {
      manager.getAppWidgetIds(provider).size
    }

    Function("canPin") {
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && manager.isRequestPinAppWidgetSupported
    }

    Function("pin") {
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && manager.isRequestPinAppWidgetSupported &&
        manager.requestPinAppWidget(provider, null, null)
    }
  }
}
