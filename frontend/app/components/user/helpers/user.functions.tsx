import { t } from '@/app/i18n/t';
import { UserModel } from '@/app/interfaces/user.interface';
import { showMessage } from '@/app/service/common/showMessage';
import { updateCreateUser } from '@/app/service/users/updateCreateUser';

export const cancelSubmitUser = (setMainData: Function | undefined) => {
    if (setMainData) {
        setMainData('clearControlElements', true);
        setMainData('showUserWindow', false);
        setMainData('isNewUser', false);
    }
}

export const onSubmitUser = (
    body: UserModel,
    isNewReference: boolean, 
    setMainData: Function| undefined,
    token: string | undefined) => {
    
    if (body.role == undefined) {
        showMessage(t("Фойдаланувчи турини танланг"), 'error', setMainData);
        return
    }

    if (body.name.trim().length != 0) {
        updateCreateUser(body, isNewReference, setMainData, token);
    } else {
        showMessage(t("Номини тулдиринг"), 'error', setMainData);
    }
}