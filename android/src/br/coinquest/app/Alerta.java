package br.coinquest.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;

/** Mostra o aviso de vencimento de fatura agendado pelo app (AlarmManager). */
public class Alerta extends BroadcastReceiver {
    private static final String CANAL = "faturas";

    static PendingIntent intencao(Context c, int n, String titulo, String texto) {
        Intent i = new Intent(c, Alerta.class);
        i.setAction("br.coinquest.app.ALERTA." + n);
        if (titulo != null) i.putExtra("titulo", titulo);
        if (texto != null) i.putExtra("texto", texto);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? 0x04000000 /* FLAG_IMMUTABLE */ : 0);
        return PendingIntent.getBroadcast(c, 1000 + n, i, flags);
    }

    /** Cancela os avisos anteriores e agenda os da lista (também usado depois de reiniciar o aparelho). */
    static void agendarTodos(Context c, String json) {
        try {
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            for (int i = 0; i < MainActivity.MAX_ALERTAS; i++) am.cancel(intencao(c, i, null, null));
            if (json == null) return;
            JSONArray a = new JSONArray(json);
            for (int i = 0; i < a.length() && i < MainActivity.MAX_ALERTAS; i++) {
                JSONObject o = a.getJSONObject(i);
                long quando = o.getLong("quando");
                if (quando <= System.currentTimeMillis()) continue;
                // dispara mesmo com o aparelho em economia de bateria (Doze), sem exigir alarme exato
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, quando, intencao(c, i, o.optString("titulo"), o.optString("texto")));
            }
        } catch (Exception ignored) { }
    }

    @Override
    public void onReceive(Context c, Intent in) {
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            Notification.Builder b, pub;
            if (Build.VERSION.SDK_INT >= 26) {
                nm.createNotificationChannel(new android.app.NotificationChannel(CANAL, "Vencimento de faturas", NotificationManager.IMPORTANCE_DEFAULT));
                b = new Notification.Builder(c, CANAL);
                pub = new Notification.Builder(c, CANAL);
            } else {
                b = new Notification.Builder(c);
                pub = new Notification.Builder(c);
            }
            Intent abrir = new Intent(c, MainActivity.class);
            abrir.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pi = PendingIntent.getActivity(c, 0, abrir, PendingIntent.FLAG_UPDATE_CURRENT | 0x04000000);
            b.setSmallIcon(R.drawable.ic_notif)
             .setContentTitle(in.getStringExtra("titulo"))
             .setContentText(in.getStringExtra("texto"))
             .setContentIntent(pi)
             .setAutoCancel(true)
             // na tela bloqueada aparece só o aviso genérico, sem nome do cartão nem valor
             .setVisibility(Notification.VISIBILITY_PRIVATE)
             .setPublicVersion(pub.setSmallIcon(R.drawable.ic_notif).setContentTitle("Coin Quest").setContentText("Fatura perto do vencimento").build());
            nm.notify(in.getAction() != null ? in.getAction().hashCode() : 1, b.build());
        } catch (Exception ignored) { }
    }
}
