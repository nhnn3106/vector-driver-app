import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';

// Cấu hình baseApi cho RTK Query
export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: fetchBaseQuery({
    baseUrl: 'https://api.example.com/v1/', // Thay bằng API thật
    prepareHeaders: (headers, { getState }) => {
      // Thêm token vào header nếu cần
      // const token = (getState() as RootState).auth.token;
      // if (token) {
      //   headers.set('authorization', `Bearer ${token}`);
      // }
      return headers;
    },
  }),
  tagTypes: [], // Thêm các tagTypes để quản lý cache (ví dụ: 'User', 'Driver')
  endpoints: (builder) => ({
    // Các endpoints sẽ được inject từ các api slices khác
  }),
});
