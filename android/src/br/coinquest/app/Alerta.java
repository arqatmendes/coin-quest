package br.coinquest.app;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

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

    @Override
    public void onReceive(Context c, Intent in) {
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            Notification.Builder b;
            if (Build.VERSION.SDK_INT >= 26) {
                // NotificationChannel não existe na API 23 usada para compilar: cria por reflexão
                Class<?> nc = Class.forName("android.app.NotificationChannel");
                Object canal = nc.getConstructor(String.class, CharSequence.class, int.class).newInstance(CANAL, "Vencimento de faturas", 3);
                NotificationManager.class.getMethod("createNotificationChannel", nc).invoke(nm, canal);
                b = Notification.Builder.class.getConstructor(Context.class, String.class).newInstance(c, CANAL);
            } else {
                b = new Notification.Builder(c);
            }
            Intent abrir = new Intent(c, MainActivity.class);
            abrir.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pi = PendingIntent.getActivity(c, 0, abrir, PendingIntent.FLAG_UPDATE_CURRENT | 0x04000000);
            b.setSmallIcon(R.drawable.ic_notif)
             .setContentTitle(in.getStringExtra("titulo"))
             .setContentText(in.getStringExtra("texto"))
             .setContentIntent(pi)
             .setAutoCancel(true);
            nm.notify(in.getAction() != null ? in.getAction().hashCode() : 1, b.build());
        } catch (Exception ignored) { }
    }
}
