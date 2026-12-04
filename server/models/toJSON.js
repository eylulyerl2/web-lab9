// Shared toJSON options for every schema: expose "id" as a string and hide "_id", "__v"
// and "passwordHash", so a password hash can never reach a response, even by accident.
export const toJSONOptions = {
  virtuals: false,
  versionKey: false,
  transform(doc, ret) {
    ret.id = String(ret._id);
    delete ret._id;
    delete ret.passwordHash;
    return ret;
  },
};