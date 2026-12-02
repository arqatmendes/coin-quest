# Coin Quest

Finanças pessoais em estilo 8-bit: saldos, receitas e despesas, gastos por categoria, faturas e investimentos, lidos do Open Finance pela API da [Pluggy](https://pluggy.ai).

- `www/` — o app (HTML/CSS/JS, sem dependências). No iPhone: abrir o link do GitHub Pages no Safari → Compartilhar → "Adicionar à Tela de Início".
- `android/` — empacotamento do APK (WebView). `android/build.sh` gera `CoinQuest.apk`.
- `devserver.js` — `node devserver.js` serve o app em http://localhost:8080 para testes.

## Como funciona

- Ao abrir, mostra na hora os dados guardados da última vez e busca as novidades na Pluggy. O botão **⟳ ATUALIZAR** pede uma sincronização nova aos bancos e recarrega. Conexões do MeuPluggy não aceitam esse pedido (sincronizam sozinhas uma vez por dia); nesse caso o app só relê o que já chegou e mostra quando será a próxima sincronização.
- Client ID, Client Secret e Item IDs da Pluggy são digitados na tela ⚙ e ficam guardados **só no aparelho**. Nenhuma chave ou dado pessoal fica neste repositório.
- A classificação das transações segue as mesmas regras da tarefa diária do painel "Minhas Finanças" (palavras-chave, categorias da Pluggy, transferências entre suas contas, retiradas e aportes PF↔PJ). Regras pessoais e nomes do aporte mensal entram na tela ⚙.

A chave de assinatura do APK (`coinquest.keystore`) **não** fica no repositório — guarde a cópia que veio junto com o APK. Sem ela, versões novas do APK não instalam por cima da anterior (seria preciso desinstalar, e os dados guardados no app se perdem).

Fontes: Press Start 2P, Silkscreen e JetBrains Mono (SIL Open Font License), em `www/fonts/`.
