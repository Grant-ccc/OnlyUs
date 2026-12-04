"""Exercise backup and recovery with two independent MySQL containers and synthetic data."""

from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from db_backup import ROOT, docker, isolated_database, isolated_dump, mysql, pack, restore, unpack


def main():
    with TemporaryDirectory() as directory, isolated_database() as source:
        mysql(source, b'CREATE TABLE schema_migrations (name VARCHAR(190) PRIMARY KEY, '
              b'checksum CHAR(64) NOT NULL, applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)) ENGINE=InnoDB;')
        for migration in sorted((ROOT / 'database' / 'migrations').glob('*.sql')):
            sql = migration.read_bytes()
            mysql(source, sql)
            mysql(source, f"INSERT INTO schema_migrations (name,checksum) VALUES ('{migration.name}','{sha256(sql).hexdigest()}');".encode())
        mysql(source, """
          INSERT INTO users (id,display_name) VALUES ('u','合成用户');
          INSERT INTO characters (id,name) VALUES ('c','合成角色');
          INSERT INTO relationships (id,user_id,character_id,settings) VALUES ('r','u','c','{}');
          INSERT INTO conversations (id,relationship_id,title) VALUES ('c1','r','合成会话');
          INSERT INTO messages (id,conversation_id,role,text,client_request_id) VALUES ('m1','c1','user','第一行\n第二行 ☕','req');
          INSERT INTO messages (id,conversation_id,role,text,reply_to_message_id,version) VALUES ('m2','c1','assistant','替换后的回复','m1',2);
          INSERT INTO budget_periods (id,user_id,period,limit_amount,spent_amount,reserved_amount) VALUES ('b','u','2026-11',20,1.25,0.01);
          INSERT INTO generation_runs (id,conversation_id,request_key,state,source_message_id,budget_period_id,actual_cost) VALUES ('g','c1','fixture','succeeded','m1','b',1.25);
          INSERT INTO daily_settings (relationship_id,next_item,schedule) VALUES ('r','book','{}');
          INSERT INTO daily_days (relationship_id,day_key,plan) VALUES ('r','2026-11-29','{"fixture":"pending outing","lifeVersion":1,"events":[{"id":"d1","moment":null,"reading":{"book":"synthetic","page":24}}]}');
          INSERT INTO daily_events (id,relationship_id,day_key,kind,title,text,occurred_at,item,reaction)
            VALUES ('d1','r','2026-11-29','outing','书店','合成日常见闻','2026-11-29 09:30:00','book','heart');
        """.encode())
        mysql(source, b"INSERT INTO journal_states (relationship_id,state) VALUES ('r','{\"avatar\":\"ears\",\"posts\":[]}');"
              b"INSERT INTO journal_requests (relationship_id,request_id,body_hash) VALUES ('r','test-request','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');")
        mysql(source, b"INSERT INTO journal_reply_jobs (post_id,relationship_id,due_at,state,reply_text,budget_period_id) VALUES ('post1','r','2026-11-29 09:30:30','succeeded','fixture reply','b');")
        mysql(source, b"INSERT INTO journal_reads(relationship_id,event_id) VALUES ('r','d1');"
              b"UPDATE messages SET reply_group_id='m1' WHERE id='m2';"
              b"INSERT INTO chat_reply_parts(id,conversation_id,source_message_id,part_index,text,due_at) VALUES ('part1','c1','m1',1,'pending fixture','2026-12-01 10:00:00');")
        mysql(source,b"INSERT INTO chat_deliveries(message_id,conversation_id,read_at,state,batch_source_id,batch_fence,claimed_at,availability) VALUES ('m1','c1',UTC_TIMESTAMP(3),'completed','m1',1,UTC_TIMESTAMP(3),'free');")
        mysql(source,b"INSERT INTO journal_reply_reads(relationship_id,post_id) VALUES ('r','post1'); UPDATE conversations SET notification_sequence=1 WHERE id='c1';")
        mysql(source,b"INSERT INTO memory_scopes(relationship_id,revision) VALUES ('r',3); INSERT INTO memories(id,relationship_id,kind,state,text) VALUES ('mem1','r','preference','active','synthetic memory'),('mem2','r','ongoing','deleted','');")
        snapshot = isolated_dump(source)
        archive = pack(snapshot, Path(directory))
        corrupt = Path(directory) / 'corrupt.zip'
        with ZipFile(archive) as original, ZipFile(corrupt, 'w') as edited:
            edited.writestr('manifest.json', original.read('manifest.json'))
            edited.writestr('database.sql', snapshot + b' ')
        try:
            unpack(corrupt)
        except ValueError:
            pass
        else:
            raise AssertionError('Invalid checksum was accepted')
        mysql(source, b"UPDATE budget_periods SET spent_amount=2.50 WHERE id='b';"
              b"INSERT INTO messages (id,conversation_id,role,text) VALUES ('m3','c1','user','new');")
        try:
            restore(source, snapshot)
        except ValueError as error:
            assert '已有数据或表结构' in str(error)
        else:
            raise AssertionError('A non-empty restore target was accepted')
        query = b'SELECT spent_amount,reserved_amount FROM budget_periods; SELECT COUNT(*) FROM messages;'
        with isolated_database() as target:
            restore(target, unpack(archive))
            assert docker('inspect', '--format', '{{.HostConfig.NetworkMode}}', target).strip() == b'none'
            assert not docker('port', target).strip()
            assert mysql(target, query).splitlines() == [b'1.250000\t0.010000', b'2']
            assert mysql(target, b"SELECT id,reply_to_message_id,version,text FROM messages WHERE id='m2';").decode().strip() == 'm2\tm1\t2\t替换后的回复'
            assert mysql(source, query).splitlines() == [b'2.500000\t0.010000', b'3']
            assert mysql(target, b"SELECT event_id FROM journal_reads; SELECT state FROM chat_reply_parts; SELECT reply_group_id FROM messages WHERE id='m2';").splitlines() == [b'd1',b'queued',b'm1']
            assert mysql(target,b"SELECT batch_source_id,batch_fence,availability FROM chat_deliveries;").splitlines()==[b'm1\t1\tfree']
            assert mysql(target,b"SELECT post_id FROM journal_reply_reads; SELECT notification_sequence FROM conversations;").splitlines()==[b'post1',b'1']
            assert mysql(target,b"SELECT revision FROM memory_scopes; SELECT text,state FROM memories ORDER BY id;").splitlines()==[b'3',b'synthetic memory\tactive',b'\tdeleted']
            assert mysql(target, b'SELECT next_item FROM daily_settings; SELECT item,reaction FROM daily_events;').splitlines() == [b'book', b'book\theart']
            assert mysql(target, b"SELECT JSON_EXTRACT(plan,'$.lifeVersion'),JSON_TYPE(JSON_EXTRACT(plan,'$.events[0].moment')),JSON_EXTRACT(plan,'$.events[0].reading.page') FROM daily_days;").strip() == b'1\tNULL\t24'
            assert mysql(target, b"SELECT JSON_UNQUOTE(JSON_EXTRACT(state,'$.avatar')) FROM journal_states; SELECT COUNT(*) FROM journal_requests;").splitlines() == [b'ears', b'1']
        mysql(source, b'DROP TABLE journal_reply_reads; DROP TABLE journal_reads; DROP TABLE chat_reply_parts; DROP TABLE journal_reply_jobs; DROP TABLE journal_requests; DROP TABLE journal_states; DROP TABLE daily_events; DROP TABLE daily_days; DROP TABLE daily_settings; '
              b"DELETE FROM schema_migrations WHERE name IN ('003_daily_companion.sql','004_journal.sql','005_journal_companion.sql');")
        legacy_snapshot = isolated_dump(source)
        with isolated_database() as legacy_target:
            restore(legacy_target, legacy_snapshot)
            assert mysql(legacy_target, query).splitlines() == [b'2.500000\t0.010000', b'3']
    print('PASS: restored chat, daily plans/items/reactions, legacy snapshots, ledger, checksum and network isolation. Source ledger and newer chat were preserved.')


if __name__ == '__main__':
    main()
