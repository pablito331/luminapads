# Lumina Pads

App Expo para tocar pads, ritmos MIDI e loops de bateria. Os arquivos dentro de `assets/` são os assets preparados para o app; modelos e fontes originais ficam fora do pacote.

## Rodar para testes

```sh
npm ci
npm start
```

Abra o projeto no Expo Go ou use `npm run android` / `npm run ios` com o ambiente nativo configurado. Na aba **Pads**, teste os pads e kits de pad. Na aba **Loops**, selecione um pacote de loop e um kit de bateria; os loops usam os sons do kit selecionado.

## Adicionar pacotes otimizados

- Kits de bateria: coloque o `.kit.json` otimizado em `assets/kits-drum/` e adicione seu `require()` ao catálogo `src/data/drumKitPackages.ts`.
- Loops: coloque o pacote `.pacote.json` em `assets/loops/` e adicione seu `require()` ao catálogo `src/data/loopPackages.ts`.
- Pads: adicione os áudios otimizados em `assets/kits/` e registre as faixas em `src/data/bundledKits.ts`.

Os `require()` estáticos são necessários para o Metro incluir os novos arquivos no app.

## Releases de teste pelo GitHub

Ao enviar uma tag no formato `vMAJOR.MINOR.PATCH` (por exemplo, `v1.0.0`), a GitHub Action cria uma release com:

- APK Android instalável diretamente em aparelho ou emulador.
- Build de iOS Simulator compactado para testes no simulador do Xcode.

Configure no repositório GitHub:

1. O secret `EXPO_TOKEN` com um token de acesso da sua conta Expo.
2. A variável `EXPO_ACCOUNT` com o nome da conta Expo que será dona do projeto.
3. Crie e envie uma tag de versão, por exemplo `git tag v1.0.0` e `git push origin v1.0.0`.

A Action cria ou vincula o projeto Expo e executa os builds pelo EAS. O build de iOS é para simulador; instalar em iPhone físico ou publicar nas lojas exige certificados e contas de desenvolvedor.
