# Coin Quest

Finanças pessoais em estilo 8-bit: saldos, receitas e despesas, gastos por categoria, orçamento, gastos recorrentes, projeção do fim do mês, faturas e investimentos, lidos do Open Finance pela API da [Pluggy](https://pluggy.ai).

- `www/` — o app (HTML/CSS/JS, sem dependências). No iPhone: abrir o link do GitHub Pages no Safari → Compartilhar → "Adicionar à Tela de Início".
- `android/` — empacotamento do APK (WebView). `android/build.sh` gera `CoinQuest.apk`.
- `devserver.js` — `node devserver.js` serve o app em http://localhost:8080 para testes.

## Como funciona

- Ao abrir, mostra na hora os dados guardados e consulta a Pluggy. Se nenhuma conexão sincronizou desde a última leitura (e as regras não mudaram), não baixa tudo de novo; senão, lê contas, transações, faturas e investimentos. Lê de novo ao voltar ao app depois de 15 minutos ou quando a internet volta.
- Conexões do MeuPluggy sincronizam sozinhas uma vez por dia; a Pluggy não deixa o app forçar essa sincronização, por isso não há botão de atualizar.
- Uma conta que falhar na leitura não derruba as outras: o app avisa em "Conexões" e mostra os lançamentos da leitura anterior dela.
- A classificação segue as regras da tarefa diária do painel "Minhas Finanças" (palavras-chave, categorias da Pluggy, transferências entre suas contas, retiradas e aportes PF↔PJ). Cada transação mostra o motivo da categoria; dá para mudar a categoria de um item ou criar uma regra a partir dele.

## Conferência de extratos

Uma vez por mês, exporte no internet banking o extrato de cada conta em **OFX** (Money/Quicken) ou **CSV** e toque em "Importar extrato". O app reconhece a conta pelo número (ou pelos lançamentos em comum), cruza os lançamentos por valor e data (até 3 dias de diferença) e mostra o que está só no extrato, o que está só no app e se o saldo do extrato bate com o saldo do app naquela data. O arquivo é lido só no aparelho; fica guardado apenas o resumo. Depois da primeira conferência, o app lembra quando alguma conta passar de 35 dias sem conferir. Cada conta mostra também a hora da última sincronização.

## Configuração

Nada pessoal fica neste repositório (ele é público). Duas formas:

- **APK:** crie `android/config.local.json` (fica fora do Git) e rode `android/build.sh`. Ele vira `js/config.js` dentro do APK, e o app só pede o Client Secret:
  ```json
  { "clientId": "…", "items": "id1,id2", "rules": { "Categoria": ["palavra"] }, "contrib": "Nome", "orcamento": "Mercado = 1500" }
  ```
  O que você mudar na tela ⚙ fica guardado no aparelho apenas quando for diferente do que veio no APK; "voltar às regras do APK" desfaz.
- **Web/iPhone:** tudo é digitado na tela ⚙ e fica só no aparelho.

Opcionalmente, um PIN (tela ⚙) cifra o Client Secret e os dados guardados (PBKDF2 + AES-GCM). Sem o PIN não há recuperação: é preciso apagar e configurar de novo.

No APK (Android 9+), depois de criar o PIN dá para ativar a **biometria** na tela ⚙: o PIN é cifrado com uma chave AES do Android Keystore que só funciona após autenticação biométrica forte (digital ou rosto classe 3), a cada uso. Cadastrar uma digital nova invalida a chave, e o app volta a pedir o PIN. Trocar ou remover o PIN desliga a biometria.

## APK

Requer (Debian/Ubuntu): `apt-get install android-sdk dalvik-exchange` e a plataforma Android 34, que não vem nos pacotes do Debian: baixe `platform-34-ext7_r03.zip` de https://dl.google.com/android/repository/ (SHA-1 `1f2e9478d6a7601425ceaa553311dc43191f103d`) e copie `android-34/android.jar` para `/usr/lib/android-sdk/platforms/android-34/`.

A chave de assinatura (`android/coinquest.keystore`) **não** fica no repositório — guarde a cópia que veio com o APK. Sem ela o `build.sh` para com erro, porque um APK com outra chave não instala por cima do anterior (reinstalar apaga os dados). A senha padrão pode ser trocada com `KS_PASS=…`. A versão sobe sozinha (número de commits).

No Android, o app agenda avisos de vencimento de fatura (2 dias antes e no dia, 9h) e pede permissão de notificação uma vez. Os avisos são refeitos sempre que o app abre.

## Segurança

Na versão web, o endereço `arqatmendes.github.io` é compartilhado com os outros sites do GitHub Pages da mesma conta, que conseguiriam ler o que o app guarda. Use o PIN na versão web ou prefira o APK (armazenamento privado do app).

Fontes: Press Start 2P, Silkscreen e JetBrains Mono (SIL Open Font License), em `www/fonts/`.
