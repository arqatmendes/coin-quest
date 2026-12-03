# Coin Quest

Finanças pessoais em estilo 8-bit: saldos, receitas e despesas, gastos por categoria, orçamento, gastos recorrentes, projeção do fim do mês, faturas e investimentos, lidos do Open Finance pela API da [Pluggy](https://pluggy.ai).

- `www/` — o app (HTML/CSS/JS, sem dependências). No iPhone: abrir o link do GitHub Pages no Safari → Compartilhar → "Adicionar à Tela de Início".
- `android/` — empacotamento do APK (WebView). `android/build.sh` gera `CoinQuest.apk`.
- `devserver.js` — `node devserver.js` serve o app em http://localhost:8080 para testes.
- `tools/teste.js` — teste de regressão da classificação com dados fictícios (`tools/fixture.js`) contra `tools/referencia.json`. Roda a cada push (GitHub Actions). Se uma mudança de regra for intencional: `node tools/teste.js --gravar`.
- `tools/versao.sh` — troca a versão do service worker antes de publicar a versão web (o Pages publica direto da branch `main`).

## Como funciona

- Ao abrir, mostra na hora os dados guardados (IndexedDB) e consulta a Pluggy. Se nenhuma conexão sincronizou desde a última leitura, não baixa nada; senão, baixa só os lançamentos dos últimos dias (os pendentes viram lançados) e, uma vez por semana, tudo. Lê de novo ao voltar ao app depois de 15 minutos ou quando a internet volta.
- O app guarda os dados crus mínimos e classifica no aparelho: criar uma regra ou mudar o aporte reclassifica na hora, sem baixar de novo. Antes de salvar uma regra, a "prévia" mostra quantos itens mudam e o efeito na sobra de cada mês.
- Faturas: a fatura fechada some da lista quando um pagamento no cartão cobre o valor (selo PAGA); cada pagamento quita uma fatura só.
- Conexões do MeuPluggy sincronizam sozinhas uma vez por dia; a Pluggy não deixa o app forçar essa sincronização, por isso não há botão de atualizar.
- Uma conexão, conta, fatura ou investimento que falhar na leitura não derruba os outros: o app avisa em "Conexões", usa os dados da leitura anterior e não grava o patrimônio do dia.
- A classificação segue as regras da tarefa diária do painel "Minhas Finanças" (palavras-chave, categorias da Pluggy, transferências entre suas contas, retiradas e aportes PF↔PJ). Cada transação mostra o motivo da categoria; dá para mudar a categoria de um item ou criar uma regra a partir dele.

## Conferência de extratos

Uma vez por mês, exporte no internet banking o extrato de cada conta em **OFX** (Money/Quicken) ou **CSV** e toque em "📜 Pergaminho Real". OFX de cartão é conferido contra o cartão. Lançamentos que batem pela soma (um PIX e a tarifa, por exemplo) contam como conferidos; diferenças já explicadas podem ser marcadas como "JÁ VI". O app reconhece a conta pelo número (ou pelos lançamentos em comum), cruza os lançamentos por valor e data (até 3 dias de diferença) e mostra o que está só no extrato, o que está só no app e se o saldo do extrato bate com o saldo do app naquela data. O arquivo é lido só no aparelho; fica guardado apenas o resumo. Depois da primeira conferência, o app lembra quando alguma conta passar de 35 dias sem conferir. Cada conta mostra também a hora da última sincronização.

## Configuração

Nada pessoal fica neste repositório (ele é público). Duas formas:

- **APK:** crie `android/config.local.json` (fica fora do Git) e rode `android/build.sh`. Ele vira `js/config.js` dentro do APK, e o app só pede o Client Secret:
  ```json
  { "clientId": "…", "items": "id1,id2", "rules": { "Categoria": ["palavra"] }, "contrib": "Nome", "orcamento": "Mercado = 1500" }
  ```
  O que você mudar na tela ⚙ fica guardado no aparelho apenas quando for diferente do que veio no APK; "voltar às regras do APK" desfaz.
- **Web/iPhone:** tudo é digitado na tela ⚙ e fica só no aparelho.

Opcionalmente, um PIN (tela ⚙: 6+ números ou uma frase-senha com letras) cifra o Client Secret e tudo o que fica guardado — lançamentos, ajustes, histórico do patrimônio e conferências (PBKDF2 + AES-GCM). O app trava de novo depois de um tempo fora (configurável). Sem o PIN não há recuperação: é preciso apagar e configurar de novo, por isso existe o **backup** (tela ⚙): regras, ajustes, orçamento, histórico e conferências num arquivo cifrado com uma senha própria.

No APK (Android 9+), depois de criar o PIN dá para ativar a **biometria** na tela ⚙: o PIN é cifrado com uma chave AES do Android Keystore que só funciona após autenticação biométrica forte (digital ou rosto classe 3), a cada uso. Cadastrar uma digital nova invalida a chave, e o app volta a pedir o PIN. Trocar ou remover o PIN desliga a biometria.

## APK

Requer (Debian/Ubuntu): `apt-get install android-sdk dalvik-exchange` e a plataforma Android 34, que não vem nos pacotes do Debian: baixe `platform-34-ext7_r03.zip` de https://dl.google.com/android/repository/ (SHA-1 `1f2e9478d6a7601425ceaa553311dc43191f103d`) e copie `android-34/android.jar` para `/usr/lib/android-sdk/platforms/android-34/`.

A chave de assinatura (`android/coinquest.keystore`) **não** fica no repositório — guarde a cópia que veio com o APK. Sem ela o `build.sh` para com erro, porque um APK com outra chave não instala por cima do anterior (reinstalar apaga os dados). A senha padrão pode ser trocada com `KS_PASS=…`. A versão sobe sozinha (data e hora do build).

No Android, o app agenda avisos de vencimento de fatura (2 dias antes e no dia, 9h), que voltam sozinhos depois de reiniciar o aparelho; na tela bloqueada o aviso não mostra valor. A tela ⚙ mostra se as notificações estão permitidas e leva aos ajustes do Android. Por padrão o APK bloqueia print e a prévia nos apps recentes (dá para liberar na ⚙).

## Segurança

Na versão web, o endereço `arqatmendes.github.io` é compartilhado com os outros sites do GitHub Pages da mesma conta, que conseguiriam ler o que o app guarda. Use o PIN na versão web ou prefira o APK (armazenamento privado do app).

Fontes: Press Start 2P, Silkscreen e JetBrains Mono (SIL Open Font License), em `www/fonts/`.
