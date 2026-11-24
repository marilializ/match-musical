USE match_musical;

-- =====================================================
-- MIGRACAO: cadastro sem senha (interface web)
-- Acao: Usuario.senha passa a aceitar NULL.
--
-- Justificativa: a interface web cadastra musicos e grupos
-- sem pedir senha, porque ainda nao existe login (o perfil e
-- escolhido em Perfil -> Trocar perfil). NULL registra o fato
-- "este usuario nao tem senha", em vez de gravar um texto
-- inventado no lugar dela. As outras regras de Usuario ficam
-- iguais: nome_usuario e email continuam NOT NULL e UNIQUE.
--
-- Quando rodar: so em bases criadas antes desta mudanca. O
-- 01_criacao_tabelas.sql ja cria a coluna assim, entao rodar
-- de novo nao muda nada (o MODIFY e idempotente).
-- Rodar como root (ou usuario com ALTER): o sync_app so tem
-- SELECT, INSERT, UPDATE, DELETE e EXECUTE.
--
--   mysql -u root -p < sql/09_cadastro_sem_senha.sql
-- =====================================================
ALTER TABLE Usuario MODIFY senha VARCHAR(255) NULL;

-- Conferencia: a coluna deve aparecer com IS_NULLABLE = 'YES'.
SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE
  FROM information_schema.COLUMNS
 WHERE TABLE_SCHEMA = 'match_musical'
   AND TABLE_NAME = 'Usuario'
   AND COLUMN_NAME = 'senha';
