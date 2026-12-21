package space.agrat.app

import android.app.Activity
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import android.util.Base64
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.File
import java.io.ByteArrayOutputStream
import java.util.concurrent.Executors

@InvokeArg
class RenderArgs {
    lateinit var data: String
    var page: Int = 1
    var width: Int = 1000
}

@TauriPlugin
class PdfPlugin(private val host: Activity): Plugin(host) {
    private val executor = Executors.newSingleThreadExecutor()

    @Command
    fun render(invoke: Invoke) {
        executor.execute {
            try {
                val args = invoke.parseArgs(RenderArgs::class.java)
                require(args.data.length <= 24 * 1024 * 1024)
                val file = File.createTempFile("pdf", ".pdf", host.cacheDir)
                try {
                    file.writeBytes(Base64.decode(args.data, Base64.DEFAULT))
                    val fd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
                    val renderer = try { PdfRenderer(fd) } catch (e: Exception) { fd.close(); throw e }
                    renderer.use {
                        it.openPage(args.page - 1).use { page ->
                            val width = args.width.coerceIn(1, 2048)
                            val height = (page.height.toLong() * width / page.width).coerceIn(1L, 4096L).toInt()
                            val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
                            try {
                                bitmap.eraseColor(Color.WHITE)
                                page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                                val stream = ByteArrayOutputStream()
                                bitmap.compress(Bitmap.CompressFormat.PNG, 100, stream)
                                val result = JSObject()
                                result.put("png", Base64.encodeToString(stream.toByteArray(), Base64.NO_WRAP))
                                invoke.resolve(result)
                            } finally { bitmap.recycle() }
                        }
                    }
                } finally { file.delete() }
            } catch (e: Exception) {
                invoke.reject("Cannot render page")
            }
        }
    }
}
