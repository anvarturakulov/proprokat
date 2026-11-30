import { DetailedHTMLProps, HTMLAttributes } from 'react';

export interface ClientDebitCreditProps
  extends DetailedHTMLProps<HTMLAttributes<HTMLDivElement>, HTMLDivElement> {
  data: any;
}
