package br.coinquest.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Depois de reiniciar o aparelho (ou atualizar o app), agenda de novo os avisos de fatura guardados. */
public class Reinicio extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent in) {
        String a = in.getAction();
        if (!Intent.ACTION_BOOT_COMPLETED.equals(a) && !"android.intent.action.MY_PACKAGE_REPLACED".equals(a)) return;
        Alerta.agendarTodos(c, c.getSharedPreferences("coinquest", Context.MODE_PRIVATE).getString("alertas", null));
    }
}
