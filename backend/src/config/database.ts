import { Pool, QueryResult, QueryResultRow } from 'pg';
import { env } from './env';

// 创建PostgreSQL连接池
const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

// 查询辅助函数
export const query = async <T extends QueryResultRow = any>(
  text: string, 
  params?: any[]
): Promise<QueryResult<T>> => {
  const start = Date.now();
  try {
    const result = await pool.query<T>(text, params);
    const duration = Date.now() - start;
    console.log('Executed query', { text: text.substring(0, 50), duration, rows: result.rowCount });
    return result;
  } catch (error) {
    console.error('Query error:', error);
    throw error;
  }
};

// 获取客户端（用于事务）
export const getClient = async () => {
  const client = await pool.connect();
  return client;
};

// 关闭连接池
export const closePool = async () => {
  await pool.end();
};

export default pool;
