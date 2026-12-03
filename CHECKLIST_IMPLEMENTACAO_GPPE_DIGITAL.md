# Checklist de Implementação — GPPE Digital 2027

Atualizado em: 2 de dezembro de 2026  
Repositório: `ronaldoeset-hub/gestao-gppe`  
Branch de trabalho: `feat/gppe-financeiro-lancamentos`

## Como atualizar este controle

- `[x]` significa concluído e verificado por evidência observável.
- `[ ]` significa pendente, inclusive quando existe somente rascunho, código não publicado ou dado não validado.
- Cada nova entrega deve atualizar este arquivo na mesma branch.
- Publicação, aplicação de migration no banco e alteração de produção somente podem ser marcadas após confirmação no serviço correspondente.

## Resultado esperado

Disponibilizar um sistema institucional da Gerência de Projetos e Programas Educacionais no qual cada usuário solicite acesso, informe sua unidade escolar e, após aprovação da GPPE, visualize e registre somente a vida financeira da unidade autorizada. A equipe da GPPE deve consultar toda a rede, validar acessos, acompanhar saldos, despesas, documentos e prestações de contas.

## Etapa 1 — Propriedade, código e ambientes

- [x] Identificar o domínio público `gppeaguaslindassme.com.br`.
- [x] Identificar o projeto Supabase `nebesbqmuwxgcrzugqfg`.
- [x] Identificar a conta GitHub `ronaldoeset-hub`.
- [x] Identificar o repositório oficial `ronaldoeset-hub/gestao-gppe`.
- [x] Confirmar permissão administrativa no repositório GitHub.
- [x] Baixar o repositório para área de trabalho local separada.
- [x] Criar a branch `feat/gppe-financeiro-lancamentos`.
- [x] Enviar a branch ao GitHub.
- [ ] Recuperar o acesso administrativo à Vercel.
- [ ] Confirmar na Vercel qual projeto está ligado ao domínio público.
- [ ] Confirmar na Vercel qual branch gera a produção.
- [ ] Conferir as variáveis de ambiente de produção sem expor segredos.
- [ ] Documentar os ambientes: desenvolvimento, homologação e produção.

## Etapa 2 — Identidade institucional

- [x] Alterar a identidade principal do cabeçalho para `GPPE Digital` na branch.
- [x] Alterar a identificação principal da tela de login para `GPPE Digital` na branch.
- [x] Atualizar a descrição principal do projeto no README.
- [ ] Remover ou substituir todas as referências visíveis a `EduConecta` nas demais telas.
- [ ] Separar definitivamente o sistema institucional da SME de qualquer atividade comercial.
- [ ] Validar nome oficial, brasão, logomarca, cores e contato institucional autorizados.
- [ ] Corrigir o contato provisório ou incorreto exibido no sistema.
- [ ] Revisar aviso institucional, rodapé, metadados e textos de compartilhamento.

## Etapa 3 — Usuários, perfis e aprovação

- [x] Confirmar o perfil de Ronaldo como `admin_sme` no Supabase.
- [x] Manter os papéis `admin_sme`, `tecnico_gppe`, `gestor_escolar`, `funcionario_escola` e `conselho_escolar` no código.
- [x] Manter o fluxo de cadastro com status pendente.
- [x] Manter a aprovação de acesso pela GPPE.
- [x] Manter vínculo do perfil com `school_unit_id`.
- [ ] Testar cadastro completo com um usuário novo.
- [ ] Testar aprovação e bloqueio pelo administrador.
- [ ] Impedir aprovação de usuário sem unidade escolar definida quando o perfil exigir unidade.
- [ ] Definir formalmente o que cada papel pode visualizar, criar, editar, excluir e exportar.
- [ ] Testar cada papel com uma conta própria de homologação.
- [ ] Criar trilha de auditoria para aprovação, mudança de papel e mudança de unidade.

## Etapa 4 — Segurança e LGPD

- [x] Proteger na branch a rota do controle financeiro contra acesso sem autenticação.
- [x] Usar RLS para limitar dados normalizados à unidade vinculada ao usuário.
- [x] Restringir rotas administrativas ao perfil autorizado.
- [ ] Aplicar em produção a proteção da rota do controle financeiro.
- [ ] Auditar todas as políticas RLS do Supabase tabela por tabela.
- [ ] Confirmar que uma escola não consegue consultar dados de outra escola pela interface nem pela API.
- [ ] Retirar dados simulados, gestores genéricos e identificadores fictícios do ambiente de produção.
- [ ] Definir retenção, backup, restauração e exclusão de dados pessoais.
- [ ] Registrar finalidade, base de acesso e responsáveis pelos dados tratados.
- [ ] Criar log imutável de alterações financeiras com usuário, data, valor anterior e valor novo.
- [ ] Revisar uploads para impedir arquivo executável, tamanho excessivo e acesso público indevido.

## Etapa 5 — Cadastro oficial das unidades escolares

- [x] Disponibilizar estrutura de `school_units` no Supabase.
- [x] Disponibilizar vínculo entre perfil e unidade escolar.
- [ ] Validar nominalmente a lista completa de escolas e creches.
- [ ] Confirmar o total oficial de unidades ativas.
- [ ] Confirmar INEP de cada unidade em fonte oficial.
- [ ] Confirmar CNPJ de cada Conselho Escolar/Unidade Executora.
- [ ] Confirmar nome oficial da unidade sem abreviação indevida.
- [ ] Remover gestores genéricos e preencher apenas dados confirmados.
- [ ] Criar rotina de inativação sem apagar o histórico financeiro.
- [ ] Importar a base validada para o Supabase.
- [ ] Conferir por amostragem e por contagem após a importação.

## Etapa 6 — Estrutura financeira por unidade

- [x] Criar tabelas para períodos, programas, alocações, planejamento, movimentos, documentos, prestação de contas e alertas.
- [x] Separar recursos por programa.
- [x] Separar `Custeio`, `Capital` e `Outros`.
- [x] Preparar períodos financeiros por exercício.
- [x] Criar formulário individual de crédito, rendimento e despesa na branch.
- [x] Criar API autenticada para lançamentos individuais na branch.
- [x] Preparar cálculo automático de saldo na migration de 2 de dezembro de 2026.
- [ ] Aplicar a migration `2026-12-02-lancamentos-financeiros-individuais.sql` no Supabase.
- [ ] Confirmar no banco os tipos `credito`, `rendimento` e `despesa`.
- [ ] Confirmar o gatilho de recálculo de saldo com teste alternativo manual.
- [ ] Definir tratamento oficial do saldo anterior/reprogramado.
- [ ] Definir tratamento de devolução, estorno e ajuste sem apagar histórico.
- [ ] Impedir despesa superior ao saldo, salvo regra administrativa expressa.
- [ ] Impedir valor zero ou negativo em lançamento comum.
- [ ] Exigir data, descrição e documento de referência conforme o tipo.
- [ ] Definir fluxo de correção por estorno, sem edição silenciosa de lançamento confirmado.

## Etapa 7 — Programas e contas bancárias

- [x] Disponibilizar cadastro de programas financeiros.
- [ ] Validar a lista oficial de programas usados pela GPPE.
- [ ] Incluir, quando aplicável: PDDE Básico Atual, PDDE Básico anterior, Educação Conectada, Cantinho da Leitura, Educação e Família, Escola e Comunidade, Tempo de Aprender, Campo e Sala de Recursos.
- [ ] Confirmar quais programas aceitam custeio, capital ou ambos.
- [ ] Criar conta bancária por unidade/programa quando necessário.
- [ ] Registrar banco, agência e conta com acesso restrito.
- [ ] Criar conciliação por extrato e competência.
- [ ] Alertar divergência entre saldo bancário e saldo do sistema.

## Etapa 8 — Documentos e comprovação

- [x] Disponibilizar estrutura para documentos financeiros.
- [x] Disponibilizar estrutura de armazenamento no Supabase.
- [ ] Vincular comprovante ao lançamento financeiro correspondente.
- [ ] Exigir tipo documental, data, competência e descrição.
- [ ] Permitir nota fiscal, comprovante de pagamento, extrato, orçamento e outros documentos autorizados.
- [ ] Criar visualização e download somente para usuários autorizados.
- [ ] Criar checklist documental por programa e prestação de contas.
- [ ] Validar limite, formato e integridade dos arquivos enviados.

## Etapa 9 — Prestação de contas e alertas

- [x] Disponibilizar estrutura de prestação de contas.
- [x] Disponibilizar estrutura de alertas financeiros.
- [ ] Definir estados oficiais: pendente, em análise, aprovado, reprovado e vencido.
- [ ] Vincular cada prestação ao exercício, programa e unidade.
- [ ] Calcular total recebido, rendimento, gasto, devolvido e saldo.
- [ ] Exibir documentos faltantes sem declarar irregularidade automática.
- [ ] Gerar alertas de prazo, saldo parado, documento ausente e divergência.
- [ ] Definir responsável e prazo de tratamento de cada alerta.
- [ ] Criar registro de análise técnica da GPPE sem substituir o processo oficial do SEI.

## Etapa 10 — Painéis e relatórios

- [x] Disponibilizar painel financeiro inicial.
- [x] Exibir planejado, recebido, executado e saldo.
- [x] Exibir movimentações e pagamentos.
- [x] Exibir prestação de contas e alertas.
- [ ] Criar visão resumida da vida financeira de uma escola em uma única tela.
- [ ] Criar filtro por unidade, exercício, programa e tipo de recurso.
- [ ] Criar relatório detalhado de lançamentos.
- [ ] Criar relatório de saldos por escola e programa.
- [ ] Criar relatório de prestações pendentes por prazo.
- [ ] Criar exportação CSV/PDF com identificação da fonte e data de geração.
- [ ] Diferenciar dado confirmado, dado pendente e dado demonstrativo.
- [ ] Validar totais críticos por consulta alternativa antes de liberar relatórios.

## Etapa 11 — Recuperação de senha e acesso

- [x] Disponibilizar páginas de login, cadastro e nova senha.
- [x] Identificar que o link antigo de recuperação direcionava ao `localhost`.
- [ ] Configurar no Supabase a URL de produção para recuperação de senha.
- [ ] Configurar URLs permitidas de homologação e produção.
- [ ] Testar solicitação, recebimento, validade e uso único do link.
- [ ] Testar sessão expirada e retorno seguro à página solicitada.
- [ ] Exibir mensagem clara para usuário pendente, bloqueado ou sem unidade vinculada.

## Etapa 12 — Qualidade técnica

- [x] Instalar dependências no ambiente local.
- [x] Executar build de produção após a primeira implementação financeira.
- [x] Confirmar build aprovado com 43 rotas e a nova API financeira.
- [x] Executar verificação de tipos durante o build.
- [ ] Corrigir o erro de lint preexistente em `src/components/mock-chart.tsx`.
- [ ] Corrigir os dois avisos de lint existentes.
- [ ] Criar testes automatizados da fórmula de saldo.
- [ ] Criar testes de autorização por perfil e unidade.
- [ ] Criar teste de cadastro, aprovação e primeiro acesso.
- [ ] Criar teste de lançamento, estorno e relatório.
- [ ] Testar responsividade em computador e celular.
- [ ] Testar acessibilidade de formulários, foco, contraste e mensagens.
- [ ] Executar revisão visual de todas as páginas afetadas.

## Etapa 13 — Homologação

- [ ] Criar ambiente de homologação separado da produção.
- [ ] Aplicar migrations primeiro na homologação.
- [ ] Cadastrar uma unidade de teste sem dados pessoais reais.
- [ ] Testar administrador, técnico e usuário escolar.
- [ ] Conferir isolamento entre duas unidades de teste.
- [ ] Conferir cálculo financeiro com valores conhecidos.
- [ ] Conferir relatório com cálculo manual alternativo.
- [ ] Registrar erros encontrados e repetir os testes após correção.
- [ ] Obter validação funcional da GPPE antes da publicação.

## Etapa 14 — Publicação controlada

- [ ] Recuperar e validar o acesso à Vercel.
- [ ] Abrir Pull Request da branch para `main`.
- [ ] Revisar integralmente as mudanças do Pull Request.
- [ ] Confirmar migrations aplicadas e variáveis de ambiente.
- [ ] Mesclar em `main` somente após homologação.
- [ ] Confirmar o deploy da Vercel como concluído.
- [ ] Abrir o domínio público e testar login, dashboard e módulo financeiro.
- [ ] Confirmar que dados antigos não foram apagados ou sobrescritos.
- [ ] Registrar versão, commit, data e responsável pela publicação.
- [ ] Preparar procedimento de retorno à versão anterior.

## Etapa 15 — Operação contínua

- [ ] Definir responsável pela aprovação de usuários.
- [ ] Definir responsável pela validação da base de unidades.
- [ ] Definir rotina mensal de conferência de saldos e lançamentos.
- [ ] Definir rotina de backup e teste de restauração.
- [ ] Criar canal de suporte e registro de incidentes.
- [ ] Criar manual curto para escola e manual administrativo para GPPE.
- [ ] Capacitar usuários antes da liberação geral.
- [ ] Revisar acessos quando houver mudança de servidor ou gestor.
- [ ] Revisar o checklist a cada entrega e manter pendências abertas até comprovação.

## Próxima execução recomendada

- [ ] Aplicar e testar a migration financeira em ambiente de homologação.
- [ ] Corrigir o lint preexistente.
- [ ] Remover as referências visíveis restantes a `EduConecta`.
- [ ] Criar testes de isolamento entre unidades e da fórmula de saldo.
